<?php

namespace App\Controller;

use App\Service\RssSyncStateStore;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;

class RssSyncController extends AbstractController
{
    #[Route('/api/rss-sync', name: 'app_rss_sync', methods: ['GET'])]
    public function __invoke(RssSyncStateStore $store): JsonResponse
    {
        return new JsonResponse($store->state(), headers: ['Cache-Control' => 'no-store']);
    }

    #[Route('/api/admin/rss-sync', name: 'app_admin_rss_sync', methods: ['GET'])]
    #[IsGranted('ROLE_ADMIN')]
    public function admin(RssSyncStateStore $store): JsonResponse
    {
        return new JsonResponse($store->state(true), headers: ['Cache-Control' => 'no-store']);
    }
}
