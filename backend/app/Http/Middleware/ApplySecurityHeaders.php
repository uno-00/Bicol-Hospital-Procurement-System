<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ApplySecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        if (! config('security.headers.enabled')) {
            return $response;
        }

        $headers = config('security.headers');

        $response->headers->set('X-Content-Type-Options', $headers['x_content_type_options']);
        $response->headers->set('X-Frame-Options', $headers['x_frame_options']);
        $response->headers->set('Referrer-Policy', $headers['referrer_policy']);
        $response->headers->set('Permissions-Policy', $headers['permissions_policy']);
        $response->headers->set('Content-Security-Policy', $headers['content_security_policy']);

        if ($headers['hsts_enabled'] && $request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', $headers['strict_transport_security']);
        }

        return $response;
    }
}
