<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'rss_sync_state')]
class RssSyncState
{
    #[ORM\Id]
    #[ORM\Column]
    private int $id = 1;

    #[ORM\Column(name: 'last_successful_at', type: Types::DATETIME_IMMUTABLE, nullable: true)]
    private ?\DateTimeImmutable $lastSuccessfulAt = null;

    #[ORM\Column(name: 'last_completed_at', type: Types::DATETIME_IMMUTABLE, nullable: true)]
    private ?\DateTimeImmutable $lastCompletedAt = null;

    #[ORM\Column(length: 16, nullable: true)]
    private ?string $status = null;

    #[ORM\Column(name: 'total_sources', options: ['default' => 0])]
    private int $totalSources = 0;

    #[ORM\Column(name: 'successful_sources', options: ['default' => 0])]
    private int $successfulSources = 0;

    #[ORM\Column(name: 'failed_sources', options: ['default' => 0])]
    private int $failedSources = 0;

    #[ORM\Column(name: 'source_errors', type: Types::JSON)]
    private array $sourceErrors = [];

    public function getLastSuccessfulAt(): ?\DateTimeImmutable
    {
        return $this->lastSuccessfulAt;
    }

    public function complete(int $totalSources, array $sourceErrors): void
    {
        $this->lastCompletedAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        $this->totalSources = $totalSources;
        $this->failedSources = count($sourceErrors);
        $this->successfulSources = $totalSources - $this->failedSources;
        $this->sourceErrors = $sourceErrors;
        $this->status = $this->failedSources ? 'partial' : 'success';
        if ($this->status === 'success') {
            $this->lastSuccessfulAt = $this->lastCompletedAt;
        }
    }

    public function publicState(): array
    {
        // Datetimes are stored as UTC, including after Doctrine hydration.
        return [
            'lastCompletedAt' => ($this->lastCompletedAt ?? $this->lastSuccessfulAt)?->format('Y-m-d\TH:i:s\Z'),
            'lastSuccessfulAt' => $this->lastSuccessfulAt?->format('Y-m-d\TH:i:s\Z'),
            'status' => $this->status ?? ($this->lastSuccessfulAt ? 'success' : null),
        ];
    }

    public function adminState(): array
    {
        return $this->publicState() + [
            'totalSources' => $this->totalSources,
            'successfulSources' => $this->successfulSources,
            'failedSources' => $this->failedSources,
            'sourceErrors' => $this->sourceErrors,
        ];
    }
}
