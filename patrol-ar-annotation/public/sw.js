/**
 * 巡逻 AR 标注助手 - Service Worker
 * 提供离线缓存支持，弱网环境下也能打开页面
 */
const CACHE_NAME = "patrol-ar-v1";

/** 需要预缓存的核心资源 */
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/landing.html",
  "/images/police-shield.png",
];

/** 安装：预缓存核心资源 */
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS);
    })
  );
  // 立即激活，不等待旧 SW
  self.skipWaiting();
});

/** 激活：清理旧缓存 */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

/** 请求拦截：缓存优先策略 */
self.addEventListener("fetch", (event) => {
  // 跳过非 GET 请求
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      // 命中缓存直接返回
      if (cached) return cached;

      // 未命中：发起网络请求并缓存
      return fetch(event.request).then((response) => {
        // 只缓存成功响应
        if (!response || response.status !== 200 || response.type !== "basic") {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, clone);
        });
        return response;
      }).catch(() => {
        // 网络失败，返回离线页（如果有的话）
        return caches.match("/index.html");
      });
    })
  );
});
