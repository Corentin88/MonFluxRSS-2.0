<?php

declare(strict_types=1);

namespace App\Tests;

use App\Controller\RssSyncController;
use App\Entity\Article;
use App\Entity\FeedSource;
use App\Entity\RssSyncState;
use App\Repository\ArticleRepository;
use App\Repository\FeedSourceRepository;
use App\Service\ArticleFetcherService;
use App\Service\RssHttpClient;
use App\Service\RssSyncStateStore;
use App\Tests\Support\RssDns;
use Doctrine\DBAL\DriverManager;
use Doctrine\ORM\EntityManager;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\ORMSetup;
use Doctrine\ORM\Tools\SchemaTool;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpClient\MockHttpClient;
use Symfony\Component\HttpClient\Response\MockResponse;
use Psr\Log\NullLogger;
use Psr\Log\LoggerInterface;
use Symfony\Component\HttpClient\Exception\TransportException;
use Symfony\Component\HttpClient\Exception\ServerException;
use Symfony\Component\Security\Http\Attribute\IsGranted;
use Symfony\Component\Security\Http\EventListener\IsGrantedAttributeListener;
use Symfony\Component\Security\Core\Authorization\AuthorizationCheckerInterface;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;
use Symfony\Component\HttpKernel\Event\ControllerArgumentsEvent;
use Symfony\Component\HttpKernel\HttpKernelInterface;
use Symfony\Component\HttpFoundation\Request;

require_once __DIR__.'/Support/RssDns.php';

final class RssSyncTest extends TestCase
{
    private EntityManager $em;

    protected function setUp(): void
    {
        // All SQL, including the import cleanup, is confined to this in-memory DB.
        $this->em = new EntityManager(DriverManager::getConnection(['driver' => 'pdo_sqlite', 'memory' => true]), ORMSetup::createAttributeMetadataConfiguration([dirname(__DIR__).'/src/Entity'], true));
        (new SchemaTool($this->em))->createSchema(array_map($this->em->getClassMetadata(...), [Article::class, FeedSource::class, RssSyncState::class]));
        RssDns::$enabled = true;
        RssDns::$answers = ['rss.test' => ['93.184.215.14'], 'korben.info' => ['93.184.215.14']];
        RssDns::$calls = [];
        RssDns::$ipv6 = [];
    }

    protected function tearDown(): void
    {
        RssDns::$enabled = false;
        $this->em->close();
    }

    public static function imports(): iterable
    {
        yield 'no new articles' => [false, false, false, false];
        yield 'new article' => [true, false, false, false];
        yield 'partial generic error' => [true, true, false, false];
        yield 'partial Korben HTTP error' => [true, true, true, false];
        yield 'partial Korben invalid XML' => [true, true, true, true];
    }

    #[DataProvider('imports')]
    public function testOnlyFullySuccessfulImportsAdvanceThePersistedTimestamp(bool $withArticle, bool $error, bool $korben, bool $invalidXml): void
    {
        $store = new RssSyncStateStore($this->em, new NullLogger());
        self::assertNull($store->state()['lastSuccessfulAt']);
        if ($error) {
            $store->recordCompletion(0, []);
            $this->em->getConnection()->update('rss_sync_state', ['last_successful_at' => '2020-01-01 00:00:00'], ['id' => 1]);
            $this->em->clear();
        }
        $sources = [];
        foreach ($error ? ['https://rss.test/ok', $korben ? 'https://korben.info/bad' : 'https://rss.test/bad'] : ['https://rss.test/ok'] as $url) {
            $source = (new FeedSource())->setName('Test')->setUrl($url)->setType('veille techno');
            $this->em->persist($source);
            $sources[] = $source;
        }
        $this->em->flush();
        $feeds = $this->createStub(FeedSourceRepository::class);
        $feeds->method('findAll')->willReturn($sources);
        $articles = $this->createStub(ArticleRepository::class);
        $articles->method('findOneBy')->willReturn(null);
        $item = $withArticle ? '<item><title>New</title><link>https://rss.test/article</link><pubDate>'.gmdate(DATE_RSS).'</pubDate><description>Preview</description></item>' : '';
        $client = new RssHttpClient(new MockHttpClient(static fn (string $method, string $url) => new MockResponse(
            str_contains($url, '/bad') ? ($invalidXml ? '<rss>' : 'error') : '<rss version="2.0"><channel><title>Test</title><link>https://rss.test/</link><description>Test</description>'.$item.'</channel></rss>',
            ['http_code' => str_contains($url, '/bad') && !$invalidXml ? 503 : 200, 'response_headers' => ['Content-Type: application/rss+xml']],
        )));
        $service = new ArticleFetcherService($feeds, $articles, $this->em, $client, $store);
        self::assertSame($withArticle ? 1 : 0, $service->fetchAndStoreArticles());
        $this->em->clear();
        $public = $store->state();
        $date = $public['lastSuccessfulAt'];
        if ($error) {
            self::assertSame('2020-01-01T00:00:00Z', $date);
        } else {
            self::assertNotNull($date);
            self::assertLessThan(10, abs(time() - strtotime($date)));
        }
        $response = (new RssSyncController())($store);
        self::assertSame(['lastCompletedAt', 'lastSuccessfulAt', 'status'], array_keys(json_decode($response->getContent(), true)));
        self::assertNotNull($public['lastCompletedAt']);
        self::assertSame($error ? 'partial' : 'success', $public['status']);
        $admin = json_decode((new RssSyncController())->admin($store)->getContent(), true);
        self::assertSame(count($sources), $admin['totalSources']);
        self::assertSame(1, $admin['successfulSources']);
        self::assertSame($error ? 1 : 0, $admin['failedSources']);
        self::assertCount($error ? 1 : 0, $admin['sourceErrors']);
        if ($error) {
            self::assertSame($sources[1]->getId(), $admin['sourceErrors'][0]['id']);
            self::assertSame('Test', $admin['sourceErrors'][0]['name']);
            self::assertNotEmpty($admin['sourceErrors'][0]['reason']);
        }
        self::assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }

    public function testGlobalFailureCannotRecordSuccess(): void
    {
        $em = $this->createMock(EntityManagerInterface::class);
        $em->expects(self::once())->method('createQueryBuilder')->willThrowException(new \RuntimeException('DB failure'));
        $store = $this->createMock(RssSyncStateStore::class);
        $store->expects(self::never())->method('recordCompletion');
        $feeds = $this->createStub(FeedSourceRepository::class);
        $feeds->method('findAll')->willReturn([]);
        $service = new ArticleFetcherService($feeds, $this->createStub(ArticleRepository::class), $em, new RssHttpClient(new MockHttpClient()), $store);
        $this->expectException(\RuntimeException::class);
        $service->fetchAndStoreArticles();
    }

    public function testEmptyStateIsExposedAsNull(): void
    {
        $store = new RssSyncStateStore($this->em, new NullLogger());
        $response = (new RssSyncController())($store);
        self::assertSame(['lastCompletedAt' => null, 'lastSuccessfulAt' => null, 'status' => null], json_decode($response->getContent(), true));
        self::assertSame([], $store->state(true)['sourceErrors']);
    }

    public function testFirstPartialRunDoesNotInventACompleteSuccess(): void
    {
        $store = new RssSyncStateStore($this->em, new NullLogger());
        $store->recordCompletion(1, [['id' => 1, 'name' => 'RSS', 'reason' => 'Erreur HTTP 503.']]);
        $this->em->clear();
        self::assertNull($store->state()['lastSuccessfulAt']);
        self::assertNotNull($store->state()['lastCompletedAt']);
        self::assertSame('partial', $store->state()['status']);
        self::assertSame(0, $store->state(true)['successfulSources']);
        $store->recordCompletion(1, []);
        self::assertSame('success', $store->state()['status']);
        self::assertSame($store->state()['lastCompletedAt'], $store->state()['lastSuccessfulAt']);
        self::assertSame([], $store->state(true)['sourceErrors']);
    }

    public function testSourceErrorsAreClassifiedAndLoggedWithoutSensitiveDetails(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(4))->method('warning')->with(self::anything(), self::callback(static fn (array $context) => array_keys($context) === ['source_id', 'reason'] && !str_contains(json_encode($context), 'SECRET')));
        $store = new RssSyncStateStore($this->em, $logger);
        $source = (new FeedSource())->setName('Example')->setUrl('https://user:SECRET@rss.test/feed?token=SECRET')->setType('veille techno');
        $http = new ServerException((new MockHttpClient(new MockResponse('SECRET', ['http_code' => 503])))->request('GET', 'https://rss.test/?token=SECRET'));
        foreach ([
            [$http, 'read', 'Erreur HTTP 503.'],
            [new TransportException('SECRET'), 'read', 'Connexion au flux impossible (réseau, délai ou destination refusée).'],
            [new \RuntimeException('SECRET'), 'xml', 'XML du flux invalide ou format RSS non reconnu.'],
            [new \RuntimeException('SECRET'), 'processing', 'Erreur de traitement des articles de cette source.'],
        ] as [$error, $stage, $reason]) {
            self::assertSame(['id' => null, 'name' => 'Example', 'reason' => $reason], $store->sourceFailure($source, $error, $stage));
        }
    }

    public function testAdminEndpointRequiresTheExistingAdminRole(): void
    {
        $attributes = (new \ReflectionMethod(RssSyncController::class, 'admin'))->getAttributes(IsGranted::class);
        self::assertCount(1, $attributes);
        self::assertSame('ROLE_ADMIN', $attributes[0]->newInstance()->attribute);
        self::assertSame([], (new \ReflectionMethod(RssSyncController::class, '__invoke'))->getAttributes(IsGranted::class));
    }

    public function testAdminGuardRejectsVisitorsAndUsersButAllowsAdmins(): void
    {
        foreach ([false, false, true] as $isAdmin) {
            $checker = $this->createMock(AuthorizationCheckerInterface::class);
            $checker->expects(self::once())->method('isGranted')->with('ROLE_ADMIN', null)->willReturn($isAdmin);
            $event = new ControllerArgumentsEvent($this->createStub(HttpKernelInterface::class), [new RssSyncController(), 'admin'], [], new Request(), HttpKernelInterface::MAIN_REQUEST);
            try {
                (new IsGrantedAttributeListener($checker))->onKernelControllerArguments($event);
                self::assertTrue($isAdmin);
            } catch (AccessDeniedException) {
                self::assertFalse($isAdmin);
            }
        }
    }

    public function testArticleFlushFailureCannotRecordACompletedRun(): void
    {
        $store = $this->createMock(RssSyncStateStore::class);
        $store->expects(self::never())->method('recordCompletion');
        $store->expects(self::never())->method('sourceFailure');
        $source = (new FeedSource())->setName('Test')->setUrl('https://rss.test/ok')->setType('veille techno');
        $this->em->persist($source);
        $this->em->flush();
        $this->em->getConnection()->executeStatement("CREATE TRIGGER fail_insert BEFORE INSERT ON Article BEGIN SELECT RAISE(ABORT, 'test flush failure'); END");
        $feeds = $this->createStub(FeedSourceRepository::class);
        $feeds->method('findAll')->willReturn([$source]);
        $articles = $this->createStub(ArticleRepository::class);
        $articles->method('findOneBy')->willReturn(null);
        $body = '<rss version="2.0"><channel><title>Test</title><link>https://rss.test/</link><description>Test</description><item><title>New</title><link>https://rss.test/article</link><pubDate>'.gmdate(DATE_RSS).'</pubDate></item></channel></rss>';
        $client = new RssHttpClient(new MockHttpClient(static fn () => new MockResponse($body, ['response_headers' => ['Content-Type: application/rss+xml']])));
        $this->expectException(\Doctrine\DBAL\Exception::class);
        (new ArticleFetcherService($feeds, $articles, $this->em, $client, $store))->fetchAndStoreArticles();
    }
}
