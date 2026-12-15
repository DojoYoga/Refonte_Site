import type { APIRoute } from 'astro';

export const GET: APIRoute = () =>
  new Response(`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Contact</title>
    <link rel="stylesheet" href="../css/0-base/common.css">
  </head>
  <body style="margin: 8px;">
    <p> Je ne sais pas quoi mettre wallah </p>
  </body>
</html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
