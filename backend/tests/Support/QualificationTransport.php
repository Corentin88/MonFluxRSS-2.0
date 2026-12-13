<?php

declare(strict_types=1);

namespace App\Service;

use App\Tests\Support\RssDns;
use Symfony\Component\HttpClient\Exception\TransportException;
use Symfony\Component\HttpClient\MockHttpClient;
use Symfony\Component\HttpClient\Response\MockResponse;

final class QualificationTransport
{
    public static function create(): MockHttpClient
    {
        require_once '/qualification/rss-dns.php';
        RssDns::$enabled = true;
        RssDns::$answers = ['rss-fixture.invalid' => ['93.184.215.14']];

        return new MockHttpClient(static function (string $method, string $url): MockResponse {
            if ($url !== 'https://rss-fixture.invalid/qualification' || !in_array($method, ['HEAD', 'GET'], true)) {
                throw new TransportException('Adresse de la fixture RSS inconnue.');
            }

            $published = gmdate(DATE_RSS);
            $rss = <<<XML
                <?xml version="1.0"?>
                <rss version="2.0"><channel>
                <title>Flux de qualification</title><link>https://example.test/</link><description>Fixture</description>
                <item><title>Article de qualification</title><link>https://example.test/article</link>
                <guid>https://example.test/article</guid><pubDate>$published</pubDate><description>Fixture</description></item>
                </channel></rss>
                XML;

            return new MockResponse($method === 'HEAD' ? '' : $rss, [
                'http_code' => 200,
                'response_headers' => ['Content-Type' => 'application/rss+xml'],
            ]);
        });
    }
}
