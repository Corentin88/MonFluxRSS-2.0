<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261110200000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Track completed and partial RSS synchronizations without changing RSS data.';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE rss_sync_state MODIFY last_successful_at DATETIME DEFAULT NULL COMMENT '(DC2Type:datetime_immutable)', ADD last_completed_at DATETIME DEFAULT NULL COMMENT '(DC2Type:datetime_immutable)', ADD status VARCHAR(16) DEFAULT NULL, ADD total_sources INT NOT NULL DEFAULT 0, ADD successful_sources INT NOT NULL DEFAULT 0, ADD failed_sources INT NOT NULL DEFAULT 0, ADD source_errors LONGTEXT DEFAULT NULL COMMENT '(DC2Type:json)'");
        $this->addSql("UPDATE rss_sync_state SET last_completed_at = last_successful_at, status = 'success', source_errors = '[]'");
        $this->addSql("ALTER TABLE rss_sync_state MODIFY source_errors LONGTEXT NOT NULL COMMENT '(DC2Type:json)'");
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Partial imports may have no successful timestamp; review the synchronization history before reverting.');
    }
}
