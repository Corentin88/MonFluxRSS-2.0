<?php

declare(strict_types=1);

namespace App\Tests\Support {
    final class RssDns
    {
        public static array $answers = [];
        public static array $calls = [];
        public static array $ipv6 = [];
        public static bool $enabled = false;
    }
}

// Deterministic DNS for Symfony's resolver; never query external DNS in tests.
namespace Symfony\Component\HttpClient {
    function gethostbynamel(string $host): array|false
    {
        if (!\App\Tests\Support\RssDns::$enabled) return \gethostbynamel($host);
        \App\Tests\Support\RssDns::$calls[] = $host;
        return \App\Tests\Support\RssDns::$answers[$host] ?? false;
    }

    function dns_get_record(string $host, int $type): array|false
    {
        if (!\App\Tests\Support\RssDns::$enabled) return \dns_get_record($host, $type);
        return \App\Tests\Support\RssDns::$ipv6[$host] ?? [];
    }

    function socket_addrinfo_lookup(string $host, mixed $service = null, array $hints = []): array|false
    {
        if (!\App\Tests\Support\RssDns::$enabled) return \socket_addrinfo_lookup($host, $service, $hints);
        return false;
    }
}
