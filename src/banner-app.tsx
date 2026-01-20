// banner-app.tsx
import "./styles/banner-index.scss";
import { useApi } from "./lib/api";
import { useEffect, useState, useRef } from "preact/hooks";
import { instasellBannerEmbedConfig } from "./banner-index";
import { GetVideoBannersExistParams } from "./types/api";
import { useBannerModalContext } from "./context/VideoBannerContext";
import ShowBanner from "./components/ShowVideoBanners";
import { safeGetItem, safeSetItem } from "./lib/safeStorage";

type BannerData = {
  bannerName?: string;
  elementId?: string;
};

export function App({
  bannerData,
  loadImmediately,
}: {
  bannerData?: BannerData;
  loadImmediately: boolean;
}) {
  const pageType = instasellBannerEmbedConfig.pageType ?? "home";
  const api = useApi();
  const [isNearViewport, setIsNearViewport] = useState<boolean>(false);
  const [pastViewerToken, setPastViewerToken] = useState<string | undefined>(
    safeGetItem("__IS_VTOK") ?? undefined
  );
  const sessionToken = safeGetItem("__IS_STOK");
  const hasTrackedImpression = useRef(false);
  const componentRef = useRef<HTMLDivElement>(null);
  const [doNotShowBanner, setDoNotShowBanner] = useState<boolean>(true);
  const { setBannerSessionToken } = useBannerModalContext();

  useEffect(() => {
    if (!componentRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry.isIntersecting) {
          setIsNearViewport(true);
        } else if (!hasTrackedImpression.current) {
          const boundingRect = entry.boundingClientRect;
          const windowHeight = window.innerHeight;
          const distanceFromViewport = boundingRect.top - windowHeight;
          const threshold = windowHeight * 0.2;
          setIsNearViewport(distanceFromViewport <= threshold && distanceFromViewport > 0);
        }
      },
      { rootMargin: "20% 0px", threshold: [0, 0.1, 0.2] }
    );

    observer.observe(componentRef.current);

    // Fallback timeout in case IntersectionObserver doesn't fire (memory pressure)
    const fallbackTimeout = setTimeout(() => {
      if (!hasTrackedImpression.current) {
        setIsNearViewport(true);
      }
    }, 5000);

    return () => {
      clearTimeout(fallbackTimeout);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (loadImmediately) {
      setIsNearViewport(true);
      hasTrackedImpression.current = true;
      setDoNotShowBanner(false);
    } else if (pageType === "home") {
      (async () => {
        try {
          const params: GetVideoBannersExistParams = {
            pageType,
            originFqdn: instasellBannerEmbedConfig.getShopDomain?.(),
          };

          const exists = await api.checkVideoBannersExist(params);
          setDoNotShowBanner(!exists);
          
          if (!exists) {
            document
              .querySelectorAll('[id^="instasell-banner-"], #instasell-banner')
              .forEach((el) => ((el as HTMLElement).style.display = "none"));
          }
        } catch (error) {
          console.log(`%cError checking banners ${error}`, "color: red;");
        }
      })();
    } else {
      setDoNotShowBanner(false);
    }
  }, []);

  useEffect(() => {
    if (!pastViewerToken) {
      (async () => {
        try {
          // Simplified: Use configured shop domain if set, otherwise fallback logic
          const configuredShopDomain = instasellBannerEmbedConfig.getShopDomain?.();
          const isLocalhost = ["localhost", "192.168.1.33", "127.0.0.1"].includes(window.location.hostname);
          
          let viewerTokenDomain;
          if (configuredShopDomain && configuredShopDomain !== "") {
            // If getShopDomain is set, use it everywhere (including localhost)
            viewerTokenDomain = configuredShopDomain;
          } else if (isLocalhost) {
            // Only fallback to hardcoded domain if getShopDomain is not set
            viewerTokenDomain = "utkarsh-s.myshopify.com";
          } else {
            // For production, use Shopify.shop or hostname
            viewerTokenDomain = typeof (window as any).Shopify === "undefined"
              ? window.location.hostname
              : (window as any).Shopify?.shop || window.location.hostname;
          }
          
          const vt = await api.getViewerToken({
            originFqdn: viewerTokenDomain,
          });
          if (vt.vt) {
            safeSetItem("__IS_VTOK", vt.vt);
            setPastViewerToken(vt.vt);
          }
        } catch (error) {
          console.log(`%c${error}`, "color: red;");
        }
      })();
    }
  }, [pastViewerToken]);

  useEffect(() => {
    if (pastViewerToken) {
      const now = Date.now();
      const storedTimeStr = safeGetItem("sessionTime", "session");
      const storedTime = storedTimeStr ? parseInt(storedTimeStr) : null;

      let st = sessionToken || generateUUID();
      if (!sessionToken) {
        safeSetItem("__IS_STOK", st);
      }

      const createNewSession = async () => {
        try {
          await api.shortVideosBoron({
            eventType: "newSession",
            source: "carousel",
            newSession: st,
          });
          safeSetItem("sessionTime", now.toString(), "session");
          setBannerSessionToken(st);
        } catch (error) {
          console.log(`%cError creating new session: ${error}`, "color: red;");
        }
      };

      if (!storedTime || 
          new Date(storedTime).getDate() !== new Date(now).getDate() ||
          now - storedTime > 30 * 60 * 1000) {
        createNewSession();
      }
    }
  }, [pastViewerToken]);

  return (
    <div id="ins-banner-section" ref={componentRef}>
      {!doNotShowBanner && pastViewerToken && (
        <ShowBanner
          bannerData={bannerData}
          isNearViewport={isNearViewport}
        />
      )}
    </div>
  );
}

function generateUUID() {
  try {
    return crypto.randomUUID();
  } catch {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}