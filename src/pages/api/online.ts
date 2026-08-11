const BUCKETS = new Map<string, Map<string, number>>();
const TTL_MS = 16_000;

function now() {
  return Date.now();
}

function cleanupBucket(bucket: Map<string, number>) {
  const current = now();
  for (const [id, last] of bucket.entries()) {
    if (current - last > TTL_MS) {
      bucket.delete(id);
    }
  }
}

export async function GET({ url }: { url: URL }) {
  const tenant = url.searchParams.get('tenant') || '9xm';
  const id = url.searchParams.get('id');

  if (!id) {
    return new Response(JSON.stringify({ error: 'missing id' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  let bucket = BUCKETS.get(tenant);
  if (!bucket) {
    bucket = new Map();
    BUCKETS.set(tenant, bucket);
  }

  bucket.set(id, now());
  cleanupBucket(bucket);

  return new Response(JSON.stringify({ count: bucket.size }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
