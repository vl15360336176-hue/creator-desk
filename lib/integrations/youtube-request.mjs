const resources = new Set(['channels', 'playlistItems', 'videos', 'search']);
const queryFields = new Set([
  'part', 'id', 'forHandle', 'playlistId', 'maxResults', 'type', 'order', 'q',
  'relevanceLanguage', 'regionCode', 'publishedAfter',
]);

// Outbound URLs may be logged by intermediaries. The credential belongs only in the header.
export function youtubeRequest(resource, params, apiKey) {
  if (!resources.has(resource)) throw new TypeError('YouTube 请求资源无效。');
  const url = new URL('https://www.googleapis.com/youtube/v3/' + resource);
  for (const [name, value] of Object.entries(params)) {
    if (!queryFields.has(name)) throw new TypeError('YouTube 查询参数无效。');
    url.searchParams.set(name, value);
  }
  return { url: url.href, headers: { 'x-goog-api-key': apiKey } };
}
