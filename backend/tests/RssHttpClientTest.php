<?php

declare(strict_types=1);

namespace App\Tests;

use App\Service\RssHttpClient;
use App\Tests\Support\RssDns;
use FeedIo\Adapter\Http\Client as FeedIoClient;
use FeedIo\FeedIo;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\NullLogger;
use Symfony\Component\HttpClient\CurlHttpClient;
use Symfony\Component\HttpClient\HttplugClient;
use Symfony\Component\HttpClient\MockHttpClient;
use Symfony\Component\HttpClient\NativeHttpClient;
use Symfony\Component\HttpClient\Response\MockResponse;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;

require_once __DIR__.'/Support/RssDns.php';

final class RssHttpClientTest extends TestCase
{
    protected function setUp(): void
    {
        RssDns::$enabled = true;
        RssDns::$answers = [
            'rss.test' => ['93.184.215.14'],
            'www.youtube.com' => ['142.250.74.206'],
            'db' => ['172.18.0.2'],
            'private.test' => ['10.0.0.1'],
        ];
        RssDns::$calls = [];
        RssDns::$ipv6 = [];
    }

    protected function tearDown(): void
    {
        RssDns::$enabled = false;
    }

    public static function unsafeUrls(): iterable
    {
        foreach ([
            'file:///etc/passwd', 'ftp://rss.test/feed', 'gopher://rss.test/',
            'http://user:password@rss.test/', 'http://127.0.0.1/', 'http://127.1/',
            'http://2130706433/', 'http://0x7f000001/', 'http://0.0.0.0/',
            'http://10.0.0.1/', 'http://172.18.0.2/', 'http://192.168.1.1/',
            'http://169.254.169.254/latest/meta-data/', 'http://100.100.100.200/',
            'http://192.0.2.1/', 'http://198.18.0.1/', 'http://198.51.100.1/',
            'http://203.0.113.1/', 'http://224.0.0.1/', 'http://255.255.255.255/',
            'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[::127.0.0.1]/',
            'http://[64:ff9b::7f00:1]/', 'http://[64:ff9b:1::a00:1]/',
            'http://[2002:7f00:1::]/', 'http://[2001::1]/',
            'http://[2001:db8::1]/', 'http://[fe80::1]/', 'http://[fd00::1]/',
            'http://[ff02::1]/', 'http://db:3306/', 'http://private.test/feed',
        ] as $url) {
            yield $url => [$url];
        }
    }

    #[DataProvider('unsafeUrls')]
    public function testUnsafeDestinationNeverReachesTransport(string $url): void
    {
        $transport = new MockHttpClient(function (): never {
            self::fail('A forbidden URL reached the HTTP transport.');
        });
        $this->expectException(TransportExceptionInterface::class);
        (new RssHttpClient($transport))->request('GET', $url)->getContent();
    }

    public function testDnsIsPinnedForEveryRequestAndCannotBeOverridden(): void
    {
        $transport = new MockHttpClient(function (string $method, string $url, array $options): MockResponse {
            self::assertSame('93.184.215.14', $options['resolve']['rss.test']);
            self::assertSame(0, $options['max_redirects']); // Redirects belong to the guard.
            self::assertSame('*', $options['no_proxy']);
            self::assertNull($options['proxy']);
            self::assertTrue($options['verify_peer']);
            self::assertSame(10.0, $options['timeout']);
            self::assertEquals(RssHttpClient::MAX_DURATION, $options['max_duration']);
            return new MockResponse('<rss/>');
        });
        $client = (new RssHttpClient($transport))->withOptions([
            'resolve' => ['rss.test' => '127.0.0.1'], 'proxy' => 'http://db:8080',
            'max_redirects' => 100, 'verify_peer' => false,
        ]);
        self::assertSame('<rss/>', $client->request('GET', 'https://rss.test/feed')->getContent());
        self::assertSame('<rss/>', $client->request('GET', 'https://rss.test/feed')->getContent());
        self::assertSame(['rss.test', 'rss.test'], RssDns::$calls);
        RssDns::$answers['rss.test'] = ['127.0.0.1'];
        $this->expectException(TransportExceptionInterface::class);
        $client->request('GET', 'https://rss.test/feed')->getContent();
    }

    public static function unsafeRedirects(): iterable
    {
        foreach (['http://private.test/secret', 'http://127.0.0.1/', 'http://[64:ff9b::7f00:1]/', 'ftp://rss.test/feed'] as $url) {
            yield $url => [$url];
        }
    }

    #[DataProvider('unsafeRedirects')]
    public function testEachRedirectIsCheckedBeforeAnotherConnection(string $target): void
    {
        $requests = 0;
        $transport = new MockHttpClient(function () use (&$requests, $target): MockResponse {
            ++$requests;
            return new MockResponse('', ['http_code' => 302, 'redirect_url' => $target, 'response_headers' => ['Location: '.$target]]);
        });
        try {
            (new RssHttpClient($transport))->request('GET', 'https://rss.test/feed')->getContent();
            self::fail('The private redirect must be rejected.');
        } catch (TransportExceptionInterface) {
            self::assertSame(1, $requests);
        }
    }

    public function testPublicRelativeRedirectAndYoutubeAtomRemainCompatible(): void
    {
        $atom = '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Videos</title><id>urn:feed</id><updated>2026-11-10T12:00:00Z</updated><entry><id>yt:video:abcdefghijk</id><title>Video</title><link href="https://www.youtube.com/watch?v=abcdefghijk"/><updated>2026-11-10T12:00:00Z</updated></entry></feed>';
        $requests = 0;
        $transport = new MockHttpClient(function (string $method, string $url, array $options) use (&$requests, $atom): MockResponse {
            ++$requests;
            self::assertSame('142.250.74.206', $options['resolve']['www.youtube.com']);
            if ($url === 'https://www.youtube.com/old') {
                return new MockResponse('', ['http_code' => 302, 'redirect_url' => 'https://www.youtube.com/feeds/videos.xml?channel_id=demo', 'response_headers' => ['Location: /feeds/videos.xml?channel_id=demo']]);
            }
            self::assertSame('https://www.youtube.com/feeds/videos.xml?channel_id=demo', $url);
            return new MockResponse($atom, ['response_headers' => ['Content-Type: application/atom+xml']]);
        });
        $feedIo = new FeedIo(new FeedIoClient(new HttplugClient(new RssHttpClient($transport))), new NullLogger());
        self::assertSame('Videos', $feedIo->read('https://www.youtube.com/old')->getFeed()->getTitle());
        self::assertSame(4, $requests); // FeedIo validates with HEAD before GET.
    }

    public function testRedirectLoopsAreBounded(): void
    {
        $transport = new MockHttpClient(fn () => new MockResponse('', [
            'http_code' => 302, 'redirect_url' => 'https://rss.test/loop', 'response_headers' => ['Location: /loop'],
        ]));
        $response = (new RssHttpClient($transport))->request('GET', 'https://rss.test/loop');
        self::assertSame(302, $response->getStatusCode());
        self::assertLessThanOrEqual(6, $transport->getRequestsCount());
        $response->cancel();
    }

    public function testChunkedBodyIsBoundedWithoutContentLength(): void
    {
        $body = (static function (): \Generator {
            for ($i = 0; $i < 6; ++$i) yield str_repeat('x', 1024 * 1024);
        })();
        $client = new RssHttpClient(new MockHttpClient(new MockResponse($body)));
        $this->expectException(TransportExceptionInterface::class);
        $client->request('GET', 'https://rss.test/feed')->getContent();
    }

    public function testConnectedIpIsAlsoChecked(): void
    {
        $transport = new MockHttpClient(function (string $method, string $url, array $options): MockResponse {
            $options['on_progress'](0, 0, ['primary_ip' => '127.0.0.1', 'url' => $url]);
            self::fail('A private connected IP must abort the request.');
        });
        $this->expectException(TransportExceptionInterface::class);
        (new RssHttpClient($transport))->request('GET', 'https://rss.test/feed')->getContent();
    }

    public function testRealTransportsNeverConnectToLoopback(): void
    {
        $listener = stream_socket_server('tcp://127.0.0.1:0');
        self::assertIsResource($listener);
        $url = 'http://'.stream_socket_get_name($listener, false).'/';
        $transports = [new NativeHttpClient()];
        if (extension_loaded('curl')) $transports[] = new CurlHttpClient();
        try {
            foreach ($transports as $transport) {
                try {
                    (new RssHttpClient($transport))->request('GET', $url)->getContent();
                    self::fail('Loopback must be rejected before connecting.');
                } catch (TransportExceptionInterface) {
                    self::assertFalse(@stream_socket_accept($listener, 0));
                }
            }
        } finally {
            fclose($listener);
        }
    }

    public function testMissingDnsFailsClosed(): void
    {
        $transport = new MockHttpClient(function (): never {
            self::fail('An unresolved host reached the transport.');
        });
        $this->expectException(TransportExceptionInterface::class);
        (new RssHttpClient($transport))->request('GET', 'https://missing.invalid/feed')->getContent();
    }

    public function testPublicIpv6DnsIsPinned(): void
    {
        RssDns::$ipv6['ipv6.test'] = [['ipv6' => '2606:4700:4700::1111']];
        $transport = new MockHttpClient(function (string $method, string $url, array $options): MockResponse {
            self::assertSame('2606:4700:4700::1111', trim($options['resolve']['ipv6.test'], '[]'));
            return new MockResponse('<rss/>');
        });
        self::assertSame('<rss/>', (new RssHttpClient($transport))->request('GET', 'https://ipv6.test/feed')->getContent());
    }

    public function testProgressRejectsAdvertisedOversizedResponses(): void
    {
        $transport = new MockHttpClient(function (string $method, string $url, array $options): MockResponse {
            $options['on_progress'](0, RssHttpClient::MAX_BYTES + 1, ['url' => $url]);
            self::fail('An oversized response must be aborted immediately.');
        });
        $this->expectException(TransportExceptionInterface::class);
        (new RssHttpClient($transport))->request('GET', 'https://rss.test/feed')->getContent();
    }

    public function testBothImportersUseTheProtectedFeedIoAdapterWithoutSql(): void
    {
        $transport = new MockHttpClient(fn () => new MockResponse(
            '<?xml version="1.0"?><rss version="2.0"><channel><title>RSS</title><link>https://rss.test/</link><description>Public feed</description></channel></rss>',
            ['response_headers' => ['Content-Type: application/rss+xml']],
        ));
        $guard = new RssHttpClient($transport);
        $em = $this->createMock(\Doctrine\ORM\EntityManagerInterface::class);
        $em->expects(self::never())->method('createQueryBuilder');
        $em->expects(self::never())->method('flush');
        $importers = [
            new \App\Command\ImportRssCommand($em, $guard, $this->createStub(\App\Service\RssSyncStateStore::class)),
            new \App\Service\ArticleFetcherService(
                $this->createStub(\App\Repository\FeedSourceRepository::class),
                $this->createStub(\App\Repository\ArticleRepository::class),
                $em,
                $guard,
                $this->createStub(\App\Service\RssSyncStateStore::class),
            ),
        ];
        foreach ($importers as $importer) {
            $feedIo = (new \ReflectionProperty($importer, 'feedIo'))->getValue($importer);
            self::assertSame('RSS', $feedIo->read('https://rss.test/feed')->getFeed()->getTitle());
        }
        self::assertGreaterThanOrEqual(2, $transport->getRequestsCount());
        $service = $importers[1];
        self::assertSame($guard, (new \ReflectionProperty($service, 'httpClient'))->getValue($service));
    }
}
