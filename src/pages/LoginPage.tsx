import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { Lock, User, Building2, Loader2 } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const { branding } = useBranding();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await login(username, password);
    if (!result.success) {
      setError(result.error || 'فشل تسجيل الدخول');
    }
    setLoading(false);
  };

  const brandColor = branding.brand_color;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4" dir="rtl">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl shadow-2xl mb-4 overflow-hidden" style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}dd)` }}>
            {branding.logo ? (
              <img src={branding.logo} alt="logo" className="w-full h-full object-contain" />
            ) : (
              <Building2 className="w-10 h-10 text-white" />
            )}
          </div>
          <h1 className="text-2xl font-bold text-white font-heading">{branding.name_en || 'M.I. Metal Industries'}</h1>
          <p className="text-slate-400 text-sm mt-1">{branding.name || 'ام اي للصناعات المعدنية'}</p>
        </div>

        <div className="bg-white/95 backdrop-blur rounded-2xl shadow-2xl p-8">
          <h2 className="text-xl font-bold text-slate-800 mb-6 text-center font-heading">تسجيل الدخول</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">اسم المستخدم</label>
              <div className="relative">
                <User className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:border-transparent transition-all outline-none font-num"
                  style={{ '--tw-ring-color': brandColor } as any}
                  placeholder="أدخل اسم المستخدم"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">كلمة السر</label>
              <div className="relative">
                <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:border-transparent transition-all outline-none font-num"
                  style={{ '--tw-ring-color': brandColor } as any}
                  placeholder="أدخل كلمة السر"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-3 text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full text-white font-semibold py-2.5 rounded-xl transition-all shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
              style={{ background: `linear-gradient(to right, ${brandColor}, ${brandColor}dd)` }}
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  جاري الدخول...
                </>
              ) : (
                'دخول'
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-slate-500 text-xs mt-6 font-num">
          M.I. Metal Industries ERP System
        </p>
      </div>
    </div>
  );
}
