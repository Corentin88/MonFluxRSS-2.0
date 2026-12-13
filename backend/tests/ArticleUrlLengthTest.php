<?php

declare(strict_types=1);

namespace App\Tests;

use App\Entity\Article;
use Doctrine\DBAL\DriverManager;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Platforms\MariaDb1027Platform;
use Doctrine\DBAL\Schema\AbstractSchemaManager;
use Doctrine\DBAL\Schema\SchemaConfig;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\EntityManager;
use Doctrine\ORM\ORMSetup;
use Doctrine\ORM\Tools\SchemaTool;
use Doctrine\DBAL\Schema\Schema;
use DoctrineMigrations\Version20261110170000;
use PHPUnit\Framework\TestCase;
use Psr\Log\NullLogger;

require_once dirname(__DIR__).'/migrations/Version20261110170000.php';

final class ArticleUrlLengthTest extends TestCase
{
    public function testDoctrineMappingSupportsLongRssValues(): void
    {
        // SchemaTool asks for schema configuration: supply it without a SQL connection.
        $schemaManager = $this->createStub(AbstractSchemaManager::class);
        $schemaManager->method('createSchemaConfig')->willReturn(new SchemaConfig());
        $connection = $this->createStub(Connection::class);
        $connection->method('getEventManager')->willReturn(new \Doctrine\Common\EventManager());
        $connection->method('getDatabasePlatform')->willReturn(new MariaDb1027Platform());
        $connection->method('createSchemaManager')->willReturn($schemaManager);
        $em = new EntityManager($connection, ORMSetup::createAttributeMetadataConfiguration([
            dirname(__DIR__).'/src/Entity',
        ], true));
        $metadata = $em->getClassMetadata(Article::class);

        foreach (['title', 'link', 'guid'] as $field) {
            self::assertSame(Types::TEXT, $metadata->getTypeOfField($field));
        }
        self::assertTrue($metadata->isNullable('guid'));
        self::assertFalse($metadata->isNullable('link'));

        $schema = (new SchemaTool($em))->getSchemaFromMetadata([
            $metadata,
            $em->getClassMetadata(\App\Entity\FeedSource::class),
        ]);
        $sql = implode("\n", $schema->toSql($connection->getDatabasePlatform()));
        self::assertStringContainsString('link LONGTEXT NOT NULL', $sql);
        self::assertStringContainsString('guid LONGTEXT DEFAULT NULL', $sql);
        self::assertStringContainsString('title LONGTEXT NOT NULL', $sql);
        foreach ($schema->getTable('article')->getIndexes() as $index) {
            self::assertSame([], array_intersect(['link', 'guid', 'title'], $index->getColumns()));
        }
    }

    public function testArticleRetainsCompleteUrlAndIndependentGuid(): void
    {
        $link = 'https://example.test/article?query='.str_repeat('abcdef', 12000).'&end=complete';
        $guid = 'urn:rss:'.str_repeat('identifiant-é-', 6000).':fin';
        $article = (new Article())->setLink($link)->setGuid($guid);

        self::assertGreaterThan(65535, strlen($link));
        self::assertSame($link, $article->getLink());
        self::assertSame($guid, $article->getGuid());
        self::assertNull($article->setGuid(null)->getGuid());
    }

    public function testMigrationPreservesValuesInStrictMariaDbTemporaryTable(): void
    {
        if (getenv('RSS_LENGTH_DB_TEST') !== '1') {
            self::markTestSkipped('Opt in with RSS_LENGTH_DB_TEST=1 and DATABASE_URL; uses only a session temporary table.');
        }

        $url = getenv('DATABASE_URL');
        self::assertIsString($url);
        $connection = DriverManager::getConnection(['url' => $url]);
        $table = $connection->getDatabasePlatform()->quoteIdentifier('rss_length_test_'.bin2hex(random_bytes(8)));
        // Session-local SQL mode and temporary DDL only. Never alter application tables.
        $connection->executeStatement("SET SESSION sql_mode = 'STRICT_TRANS_TABLES'");
        $connection->executeStatement("CREATE TEMPORARY TABLE $table (title VARCHAR(255) NOT NULL, link VARCHAR(255) NOT NULL, guid VARCHAR(255) DEFAULT NULL) CHARACTER SET utf8mb4");

        try {
            $connection->executeStatement("INSERT INTO $table (title, link, guid) VALUES (?, ?, ?)", ['Existing', 'https://example.test/old', null]);
            $migration = new Version20261110170000($connection, new NullLogger());
            $migration->up(new Schema());
            foreach ($migration->getSql() as $query) {
                // Run the actual migration SQL exclusively against our random temporary table.
                self::assertStringStartsWith('ALTER TABLE article ', $query->getStatement());
                $connection->executeStatement(str_replace('ALTER TABLE article ', "ALTER TABLE $table ", $query->getStatement()));
            }

            $link = 'https://example.test/?q='.str_repeat('a', 70000).'&tail=preserved';
            $guid = 'urn:rss:'.str_repeat('é', 35000).':complete';
            $title = str_repeat('Titre long é ', 100);
            $connection->executeStatement("INSERT INTO $table (title, link, guid) VALUES (?, ?, ?)", [$title, $link, $guid]);
            $row = $connection->fetchAssociative("SELECT title, link, guid FROM $table WHERE guid = ?", [$guid]);
            self::assertSame(['title' => $title, 'link' => $link, 'guid' => $guid], $row);

            // Distinct GUIDs with a common prefix beyond 255 characters stay distinct.
            $connection->executeStatement("INSERT INTO $table (title, link, guid) VALUES (?, ?, ?)", [$title, $link.'2', $guid.'2']);
            self::assertSame(1, (int) $connection->fetchOne("SELECT COUNT(*) FROM $table WHERE guid = ?", [$guid]));
            self::assertSame('https://example.test/old', $connection->fetchOne("SELECT link FROM $table WHERE guid IS NULL"));
            self::assertStringContainsString('STRICT_TRANS_TABLES', $connection->fetchOne('SELECT @@SESSION.sql_mode'));
        } finally {
            $connection->executeStatement("DROP TEMPORARY TABLE $table");
            $connection->close();
        }
    }

    public function testRollbackRefusesPotentialTruncation(): void
    {
        $connection = DriverManager::getConnection([
            'driver' => 'pdo_mysql',
            'serverVersion' => '12.1.2-MariaDB',
        ]);
        $migration = new Version20261110170000($connection, new NullLogger());

        self::assertFalse($migration->isTransactional());
        $this->expectException(\Doctrine\Migrations\Exception\IrreversibleMigration::class);
        $migration->down(new Schema());
    }
}
