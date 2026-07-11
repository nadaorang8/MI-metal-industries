import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '../lib/supabase';

interface Branding {
  name: string;
  name_en: string;
  logo: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  brand_color: string;
}

const DEFAULT_BRANDING: Branding = {
  name: '',
  name_en: '',
  logo: null,
  address: null,
  phone: null,
  email: null,
  brand_color: '#c10b0b',
};

interface BrandingContextValue {
  branding: Branding;
  loading: boolean;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  loading: true,
});

export function useBranding() {
  return useContext(BrandingContext);
}

function shadeColor(color: string, percent: number): string {
  const num = parseInt(color.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = Math.max(0, Math.min(255, (num >> 16) + amt));
  const G = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) + amt));
  const B = Math.max(0, Math.min(255, (num & 0x0000ff) + amt));
  return '#' + ((1 << 24) + (R << 16) + (G << 8) + B).toString(16).slice(1);
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<Branding>(DEFAULT_BRANDING);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.from('company_settings').select('*').maybeSingle();
        if (data) {
          const b: Branding = {
            name: data.name || '',
            name_en: data.name_en || '',
            logo: data.logo || null,
            address: data.address || null,
            phone: data.phone || null,
            email: data.email || null,
            brand_color: data.brand_color || '#c10b0b',
          };
          setBranding(b);
          const color = b.brand_color;
          document.documentElement.style.setProperty('--brand-color', color);
          document.documentElement.style.setProperty('--brand-color-dark', shadeColor(color, -20));
          try {
            localStorage.setItem('erp_branding', JSON.stringify({
              brand_color: color,
              logo: b.logo,
              name_en: b.name_en,
              name: b.name,
            }));
          } catch {}
          if (b.logo) {
            const link = document.querySelector("link[rel~='icon']") as HTMLLinkElement || document.createElement('link');
            link.rel = 'icon';
            link.href = b.logo;
            if (!link.parentNode) document.head.appendChild(link);
          }
          if (b.name_en) document.title = b.name_en + ' - نظام إدارة متكامل';
        }
      } catch {}
      setLoading(false);
    })();
  }, []);

  return (
    <BrandingContext.Provider value={{ branding, loading }}>
      {children}
    </BrandingContext.Provider>
  );
}
