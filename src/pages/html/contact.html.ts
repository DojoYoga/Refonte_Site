import type { APIRoute } from 'astro';

export const GET: APIRoute = () =>
  new Response('<p> Je ne sais pas quoi mettre wallah </p>', {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
