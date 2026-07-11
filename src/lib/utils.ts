export function formatCurrency(amount: number, currency = 'EGP'): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));
  return `${amount < 0 ? '(' : ''}${formatted} ${currency}${amount < 0 ? ')' : ''}`;
}

export function formatNumber(amount: number, decimals = 2): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(Math.abs(amount));
  return amount < 0 ? `(${formatted})` : formatted;
}

export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatDateShort(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-GB');
}

export function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

export function generateDocNumber(prefix: string): string {
  const date = new Date();
  const year = date.getFullYear();
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `${prefix}-${year}-${random}`;
}

export async function logActivity(
  userId: string | null,
  userName: string | null,
  action: string,
  module: string,
  details?: string
) {
  try {
    await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/activity_log`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        user_id: userId,
        user_name: userName,
        action,
        module,
        details,
      }),
    });
  } catch {
    // silent fail - logging is non-critical
  }
}
