<?php

namespace App\Service;

use App\Entity\RssSyncState;
use App\Entity\FeedSource;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;
use Symfony\Contracts\HttpClient\Exception\HttpExceptionInterface;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;

class RssSyncStateStore
{
    public function __construct(private EntityManagerInterface $em, private LoggerInterface $logger)
    {
    }

    public function recordCompletion(int $totalSources, array $sourceErrors): void
    {
        $state = $this->em->find(RssSyncState::class, 1) ?? new RssSyncState();
        $state->complete($totalSources, $sourceErrors);
        $this->em->persist($state);
        $this->em->flush();
    }

    public function state(bool $admin = false): array
    {
        $state = $this->em->find(RssSyncState::class, 1);
        if ($state) {
            return $admin ? $state->adminState() : $state->publicState();
        }
        $empty = ['lastCompletedAt' => null, 'lastSuccessfulAt' => null, 'status' => null];
        return $admin ? $empty + ['totalSources' => 0, 'successfulSources' => 0, 'failedSources' => 0, 'sourceErrors' => []] : $empty;
    }

    public function sourceFailure(FeedSource $source, \Throwable $error, string $stage): array
    {
        $reason = match ($stage) {
            'xml' => 'XML du flux invalide ou format RSS non reconnu.',
            'read' => 'Lecture du flux impossible (réseau ou format RSS).',
            default => 'Erreur de traitement des articles de cette source.',
        };
        for ($cause = $error; $cause; $cause = $cause->getPrevious()) {
            if ($cause instanceof HttpExceptionInterface || $cause instanceof \Http\Client\Exception\HttpException) {
                $reason = 'Erreur HTTP '.$cause->getResponse()->getStatusCode().'.';
                break;
            }
            if ($cause instanceof TransportExceptionInterface || $cause instanceof \Psr\Http\Client\NetworkExceptionInterface || $cause instanceof \Http\Client\Exception\NetworkException) {
                $reason = 'Connexion au flux impossible (réseau, délai ou destination refusée).';
                break;
            }
            if ($cause instanceof \DOMException || str_contains($cause::class, 'Parser') || str_contains($cause::class, 'Xml')) {
                $reason = 'XML du flux invalide ou format RSS non reconnu.';
            }
        }
        // Never log raw exceptions, response bodies or URLs, which may contain credentials.
        $this->logger->warning('Échec de synchronisation d’une source RSS.', ['source_id' => $source->getId(), 'reason' => $reason]);
        return ['id' => $source->getId(), 'name' => $source->getName(), 'reason' => $reason];
    }
}
