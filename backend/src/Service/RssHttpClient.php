<?php

declare(strict_types=1);

namespace App\Service;

use Symfony\Component\HttpClient\AsyncDecoratorTrait;
use Symfony\Component\HttpClient\Exception\TransportException;
use Symfony\Component\HttpClient\NoPrivateNetworkHttpClient;
use Symfony\Component\HttpClient\Response\AsyncResponse;
use Symfony\Component\HttpFoundation\IpUtils;
use Symfony\Contracts\HttpClient\ChunkInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;
use Symfony\Contracts\HttpClient\ResponseInterface;

/** The only HTTP transport used by RSS readers, including FeedIo's PSR adapter. */
final class RssHttpClient implements HttpClientInterface
{
    use AsyncDecoratorTrait;

    public const MAX_BYTES = 5 * 1024 * 1024;
    public const MAX_DURATION = 20;

    // Complete the older Symfony list: shared, documentation, benchmarking,
    // multicast and IPv6 transition/translation networks must also be rejected.
    private const BLOCKED_SUBNETS = [
        ...IpUtils::PRIVATE_SUBNETS,
        '100.64.0.0/10', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24',
        '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4',
        // Only IPv6 global unicast (2000::/3) is eligible, with exceptions below.
        '::/3', '4000::/2', '8000::/1',
        '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20',
    ];

    private array $defaultOptions = [];

    public function __construct(private HttpClientInterface $client)
    {
    }

    public function request(string $method, string $url, array $options = []): ResponseInterface
    {
        $parts = parse_url($url);
        if (!$parts || !isset($parts['host']) || !in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
            || isset($parts['user']) || isset($parts['pass'])) {
            throw new TransportException('RSS URLs must use HTTP(S) without credentials.');
        }

        $options = array_replace($this->defaultOptions, $options);
        $progress = $options['on_progress'] ?? null;
        $started = microtime(true);
        // Security options cannot be weakened by the PSR adapter or withOptions().
        $options = array_replace($options, [
            'max_redirects' => 5,
            'timeout' => 10,
            'max_duration' => self::MAX_DURATION,
            'proxy' => null,
            'no_proxy' => '*',
            'resolve' => [],
            'extra' => [],
            'verify_peer' => true,
            'verify_host' => true,
            'on_progress' => static function (int $downloaded, int $size, array $info) use ($progress, $started): void {
                if ($downloaded > self::MAX_BYTES || $size > self::MAX_BYTES) {
                    throw new TransportException('RSS response exceeds the 5 MiB limit.');
                }
                if (microtime(true) - $started > self::MAX_DURATION) {
                    throw new TransportException('RSS download exceeded its time limit.');
                }
                if ($progress !== null) {
                    $progress($downloaded, $size, $info);
                }
            },
        ]);

        // Symfony checks and pins the selected DNS address via "resolve", and
        // validates every redirect before connecting. A fresh decorator avoids
        // the unpinned DNS-cache path in older Symfony versions (GHSA-c7hm-wqwp-f9v8).
        $protected = new NoPrivateNetworkHttpClient($this->client, self::BLOCKED_SUBNETS);
        $bytes = 0;

        return new AsyncResponse($protected, $method, $url, $options, static function (ChunkInterface $chunk) use (&$bytes): \Generator {
            if ($chunk->getError() === null && !$chunk->isTimeout()) {
                // Count decoded bytes too: Content-Length/progress alone does
                // not protect against compressed responses or chunked bodies.
                $bytes += strlen($chunk->getContent());
                if ($bytes > self::MAX_BYTES) {
                    throw new TransportException('RSS response exceeds the 5 MiB limit.');
                }
            }
            yield $chunk;
        });
    }

    public function withOptions(array $options): static
    {
        $clone = clone $this;
        $clone->defaultOptions = array_replace($this->defaultOptions, $options);

        return $clone;
    }
}
