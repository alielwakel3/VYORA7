import { router, json, error, secrets } from '@appdeploy/sdk';

export const handler = router({
  'GET /api/youtube/search': [async ({ query }) => {
    const searchTerm = (query.q || '').trim();
    if (searchTerm.length < 2 || searchTerm.length > 100) {
      return error('اكتب عبارة بحث من حرفين إلى 100 حرف.', 400);
    }

    let apiKey: string;
    try {
      apiKey = await secrets.readSecret('YOUTUBE_DATA_API_KEY');
    } catch {
      return error('إعداد البحث غير مكتمل. يرجى المحاولة لاحقًا.', 503);
    }

    try {
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        maxResults: '12',
        q: searchTerm,
        safeSearch: 'moderate',
        key: apiKey,
      });
      const response = await fetch('https://www.googleapis.com/youtube/v3/search?' + params.toString(), {
        signal: AbortSignal.timeout(10000),
      });
      const payload = await response.json() as {
        items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string }; default?: { url?: string } } } }>;
        error?: { errors?: Array<{ reason?: string }>; message?: string };
      };
      if (!response.ok) {
        const reason = payload.error?.errors?.[0]?.reason;
        if (response.status === 403 && reason === 'quotaExceeded') {
          return error('تم الوصول إلى الحد اليومي للبحث. حاول مرة أخرى لاحقًا.', 429);
        }
        console.error('YouTube search request failed:', response.status, reason || 'api_error');
        return error('تعذر البحث في YouTube حاليًا. تحقق من إعدادات الخدمة وحاول لاحقًا.', 502);
      }
      const items = (payload.items || []).flatMap(item => {
        const id = item.id?.videoId;
        const snippet = item.snippet;
        if (!id || !snippet?.title) return [];
        const thumbnail = snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || '';
        return [{ id, title: snippet.title, channel: snippet.channelTitle || '', thumbnail }];
      });
      return json({ items });
    } catch (cause) {
      console.error('YouTube search network error:', cause instanceof Error ? cause.message : 'unknown');
      return error('الاتصال بـ YouTube لم يكتمل. حاول مرة أخرى.', 502);
    }
  }],
});