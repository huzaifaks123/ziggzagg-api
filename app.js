import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('./public/index.html', import.meta.url));

export function createApp(store) {
  return createServer({requestTimeout: 15000}, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'; script-src 'self'");
    const send = (code, data) => {
      res.writeHead(code, {'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    const path = req.url.split('?')[0];
    const get = req.method === 'GET' || req.method === 'HEAD';
    try {
      if (get && (path === '/' || path === '/form.js')) {
        res.setHeader('Content-Type', path === '/' ? 'text/html; charset=utf-8' : 'text/javascript');
        return res.end(path === '/' ? page : script);
      }
      if (get && path === '/health') return send(200, {status:'ok', mode:store.mode});
      if (get && path === '/ready') {
        await store.ready();
        return send(200, {status:'ready', mode:store.mode});
      }
      if (path !== '/api/tickets') return send(404, {error:'Page not found'});
      if (req.method !== 'POST') {
        res.setHeader('Allow','POST');
        return send(405, {error:'POST required'});
      }
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
        return send(415, {error:'Send JSON'});
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 8192) return send(413, {error:'Request exceeds 8 KiB'});
        chunks.push(chunk);
      }
      let data;
      try { data = JSON.parse(Buffer.concat(chunks).toString()); }
      catch { return send(400, {error:'Invalid JSON'}); }
      const [email, subject, message] = ['email','subject','message'].map(key =>
        typeof data?.[key] === 'string' ? data[key].trim() : '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
          !subject || subject.length > 120 || !message || message.length > 1500)
        return send(422, {error:'Check email, subject (1–120) and message (1–1500).'});
      const id = randomUUID();
      await store.save({id,email,subject,message});
      return send(201, {id, mode:store.mode});
    } catch (error) {
      console.error('Request failed', error.code || 'unavailable');
      send(503, {error:'Service unavailable'});
    }
  });
}
const script = readFileSync(new URL('./public/form.js', import.meta.url));
