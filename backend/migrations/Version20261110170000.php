<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Platforms\AbstractMySQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261110170000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Preserve full RSS links, GUIDs and titles using Doctrine text columns.';
    }

    public function isTransactional(): bool
    {
        // MariaDB/MySQL ALTER TABLE causes an implicit commit.
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->abortIf(
            !$this->connection->getDatabasePlatform() instanceof AbstractMySQLPlatform,
            'This migration requires MariaDB or MySQL.',
        );

        // Doctrine TEXT without a length maps to LONGTEXT on MariaDB/MySQL.
        // No index on these columns exists in the versioned schema.
        $this->addSql('ALTER TABLE article MODIFY title LONGTEXT NOT NULL, MODIFY link LONGTEXT NOT NULL, MODIFY guid LONGTEXT DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException(
            'Restoring VARCHAR(255) could truncate imported RSS values. A reviewed data migration is required.',
        );
    }
}
