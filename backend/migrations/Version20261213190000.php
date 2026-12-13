<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261213190000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return "Aligne le JSON de l'état RSS et l'index Messenger sur le schéma Doctrine actuel.";
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->abortIf(
            (bool) $this->connection->fetchOne('SELECT 1 FROM rss_sync_state WHERE NOT JSON_VALID(source_errors) LIMIT 1'),
            'Un état RSS contient du JSON invalide.',
        );
        $this->addSql("ALTER TABLE rss_sync_state MODIFY source_errors JSON NOT NULL COMMENT '(DC2Type:json)'");
        $this->addSql('ALTER TABLE messenger_messages
            DROP INDEX IDX_75EA56E0FB7336F0,
            DROP INDEX IDX_75EA56E0E3BD61CE,
            DROP INDEX IDX_75EA56E016BA31DB,
            ADD INDEX IDX_75EA56E0FB7336F0E3BD61CE16BA31DBBF396750 (queue_name, available_at, delivered_at, id)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql("ALTER TABLE rss_sync_state MODIFY source_errors LONGTEXT NOT NULL COMMENT '(DC2Type:json)'");
        $this->addSql('ALTER TABLE messenger_messages
            DROP INDEX IDX_75EA56E0FB7336F0E3BD61CE16BA31DBBF396750,
            ADD INDEX IDX_75EA56E0FB7336F0 (queue_name),
            ADD INDEX IDX_75EA56E0E3BD61CE (available_at),
            ADD INDEX IDX_75EA56E016BA31DB (delivered_at)');
    }
}
