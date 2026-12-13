<?php

namespace App\Controller;

use App\Service\ArticleFetcherService;
use App\Service\RssSyncStateStore;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Contrôleur pour la gestion des articles
 * 
 * Ce contrôleur expose des endpoints API pour la gestion des articles,
 * notamment pour la mise à jour des articles depuis les flux RSS.
 */
class ArticleController extends AbstractController
{
    /**
     * Met à jour les articles en les récupérant depuis les flux RSS
     * 
     * Cette méthode est accessible via une requête POST sur /api/update-articles
     * Elle déclenche la récupération et le stockage des nouveaux articles
     * depuis les flux RSS configurés.
     * 
     * @param ArticleFetcherService $articleFetcher Service de récupération des articles
     * @return JsonResponse Réponse JSON contenant le nombre d'articles ajoutés
     */
    #[Route('/api/update-articles', name: 'app_update_articles', methods: ['POST'])]
    public function updateArticles(ArticleFetcherService $articleFetcher, Connection $connection, RssSyncStateStore $state): JsonResponse
    {
        // MariaDB nomme les verrous à l'échelle du serveur, partagé par plusieurs applications.
        $lockName = hash('sha256', 'monfluxrss:refresh:'.$connection->getDatabase());
        $acquired = $connection->fetchOne('SELECT GET_LOCK(?, 0)', [$lockName]);
        if ((string) $acquired === '0') {
            return $this->json(['message' => 'Une actualisation est déjà en cours.'], 409);
        }
        if ((string) $acquired !== '1') {
            throw new \RuntimeException("Impossible de verrouiller l'actualisation RSS.");
        }

        try {
            $count = $articleFetcher->fetchAndStoreArticles();
            $result = $state->state(true);

            return $this->json([
                'message' => "$count nouveaux articles ajoutés.",
                'status' => $result['status'],
                'failedSources' => $result['failedSources'],
            ]);
        } finally {
            $connection->executeQuery('SELECT RELEASE_LOCK(?)', [$lockName]);
        }
    }
}
