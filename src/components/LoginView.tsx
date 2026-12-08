import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Lock,
  Mail,
  User,
  UserPlus,
} from 'lucide-react';
import {
  fetchAllergens,
  fetchSampleAccounts,
  loginWithDemoUser,
  loginWithEmail,
  registerUser,
} from '../api';
import type { Allergen, SampleAccountHint, SampleUser } from '../types';

interface LoginViewProps {
  onLoginSuccess: (user: SampleUser) => void;
  onOpenEmergency: () => void;
}

type AuthMode = 'login' | 'register';

export function LoginView({ onLoginSuccess, onOpenEmergency }: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');

  // 로그인 폼 상태
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingUserId, setDemoLoadingUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  // 회원가입 폼 상태
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [selectedAllergenIds, setSelectedAllergenIds] = useState<number[]>([]);
  const [showAllergenPicker, setShowAllergenPicker] = useState(false);

  // 기준 데이터 / 샘플 계정
  const [samples, setSamples] = useState<SampleAccountHint[]>([]);
  const [samplesLoading, setSamplesLoading] = useState(true);
  const [allAllergens, setAllAllergens] = useState<Allergen[]>([]);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSamplesLoading(true);

    fetchSampleAccounts()
      .then((list) => {
        if (!cancelled) setSamples(list);
      })
      .catch(() => {
        if (!cancelled) setSamples([]);
      })
      .finally(() => {
        if (!cancelled) setSamplesLoading(false);
      });

    fetchAllergens()
      .then((list) => {
        if (!cancelled) setAllAllergens(list);
      })
      .catch(() => {
        if (!cancelled) setAllAllergens([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSwitchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    if (nextMode === 'register') {
      setNoticeMessage(null);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('이메일과 비밀번호를 모두 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await loginWithEmail(trimmedEmail, password);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = regName.trim();
    const trimmedEmail = regEmail.trim();

    if (!trimmedName) {
      setError('이름을 입력해 주세요.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('유효한 이메일 주소를 입력해 주세요.');
      return;
    }
    if (regPassword.length < 6) {
      setError('비밀번호는 6자 이상으로 입력해 주세요.');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setError('비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await registerUser({
        user_name: trimmedName,
        email: trimmedEmail,
        password: regPassword,
        allergenIds: selectedAllergenIds,
      });

      // 회원가입 완료 후 로그인 탭으로 전환해 바로 로그인할 수 있도록 안내
      setMode('login');
      setEmail(res.user.email);
      setPassword('');
      setRegName('');
      setRegEmail('');
      setRegPassword('');
      setRegPasswordConfirm('');
      setSelectedAllergenIds([]);
      setShowAllergenPicker(false);
      setNoticeMessage('회원가입이 완료되었습니다. 가입한 비밀번호로 로그인해 주세요.');
      window.setTimeout(() => {
        passwordInputRef.current?.focus();
      }, 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : '회원가입에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAllergen = (id: number) => {
    setSelectedAllergenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectSample = async (account: SampleAccountHint) => {
    if (submitting || demoLoadingUserId !== null) return;
    setDemoLoadingUserId(account.user_id);
    setError(null);
    setNoticeMessage(null);
    try {
      const res = await loginWithDemoUser(account.user_id);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '샘플 계정 로그인에 실패했습니다.');
    } finally {
      setDemoLoadingUserId(null);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-5 py-2 sm:py-6">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">알레르기 체크</h1>
        <p className="text-sm text-[var(--sub)]">
          개인별 알레르기 유발물질에 맞춰 식품 섭취 가능 여부를 확인하세요.
        </p>
      </div>

      {/* 응급 상황이면 바로 열기 (로그인 없이 접근 가능) */}
      <button
        type="button"
        onClick={onOpenEmergency}
        className="w-full min-h-[60px] rounded-2xl bg-[#d6261b] text-white px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:brightness-95 active:scale-[0.99] transition-transform cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <AlertTriangle className="w-6 h-6 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="block text-base sm:text-lg font-bold leading-tight">
              응급 상황이면 바로 열기
            </span>
            <span className="block text-xs text-white/90 mt-0.5">
              로그인 없이 119 신고·대처 요령·가까운 응급실을 확인하세요
            </span>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
      </button>

      {/* 로그인 / 회원가입 카드 */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1">
          <button
            type="button"
            onClick={() => handleSwitchMode('login')}
            className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[var(--ink)] text-[var(--bg)]'
                : 'text-[var(--sub)] hover:text-[var(--ink)]'
            }`}
          >
            로그인
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('register')}
            className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-[var(--ink)] text-[var(--bg)]'
                : 'text-[var(--sub)] hover:text-[var(--ink)]'
            }`}
          >
            회원가입
          </button>
        </div>

        {noticeMessage && (
          <p
            role="status"
            className="rounded-xl border border-[#166534]/30 bg-[#166534]/10 px-3.5 py-2.5 text-xs font-bold text-[#166534] dark:text-emerald-300"
          >
            {noticeMessage}
          </p>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <p className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--sub)]">
              회원가입한 계정으로 로그인하거나, 아래 샘플 계정으로 바로 체험할 수 있습니다.
            </p>

            <div>
              <label htmlFor="login-email" className="block text-sm font-bold mb-1.5">
                이메일
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[var(--sub)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="이메일 주소 입력"
                  className="w-full h-12 rounded-xl border border-[var(--ink)] bg-[var(--bg)] pl-10 pr-3.5 text-base text-[var(--ink)] placeholder:text-[var(--sub)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-bold mb-1.5">
                비밀번호
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[var(--sub)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={passwordInputRef}
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="비밀번호 입력 (샘플 계정은 공통 데모 비밀번호)"
                  className="w-full h-12 rounded-xl border border-[var(--ink)] bg-[var(--bg)] pl-10 pr-3.5 text-base text-[var(--ink)] placeholder:text-[var(--sub)]"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-[var(--danger)]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-[var(--ink)] text-[var(--bg)] font-bold text-base hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {submitting ? '로그인 중...' : '로그인'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            <p className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--sub)]">
              새 계정을 만들면 나만의 알레르기 정보와 판정 기록을 저장해 이용할 수 있습니다.
            </p>

            <div>
              <label htmlFor="reg-name" className="block text-sm font-bold mb-1.5">
                이름
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[var(--sub)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  maxLength={50}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="이름 입력 (예: 홍길동)"
                  className="w-full h-12 rounded-xl border border-[var(--ink)] bg-[var(--bg)] pl-10 pr-3.5 text-base text-[var(--ink)] placeholder:text-[var(--sub)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-bold mb-1.5">
                이메일
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[var(--sub)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  maxLength={100}
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-12 rounded-xl border border-[var(--ink)] bg-[var(--bg)] pl-10 pr-3.5 text-base text-[var(--ink)] placeholder:text-[var(--sub)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-bold mb-1.5">
                비밀번호
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[var(--sub)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={100}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="6자 이상 입력"
                  className="w-full h-12 rounded-xl border border-[var(--ink)] bg-[var(--bg)] pl-10 pr-3.5 text-base text-[var(--ink)] placeholder:text-[var(--sub)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-password-confirm" className="block text-sm font-bold mb-1.5">
                비밀번호 확인
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[var(--sub)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="reg-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={100}
                  value={regPasswordConfirm}
                  onChange={(e) => setRegPasswordConfirm(e.target.value)}
                  placeholder="비밀번호 한 번 더 입력"
                  className="w-full h-12 rounded-xl border border-[var(--ink)] bg-[var(--bg)] pl-10 pr-3.5 text-base text-[var(--ink)] placeholder:text-[var(--sub)]"
                />
              </div>
            </div>

            {allAllergens.length > 0 && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]">
                <button
                  type="button"
                  onClick={() => setShowAllergenPicker((prev) => !prev)}
                  className="w-full px-3.5 min-h-[44px] flex items-center justify-between text-xs font-bold text-[var(--ink)] cursor-pointer"
                >
                  <span>
                    보유 알레르기 선택 (선택 · {selectedAllergenIds.length}종)
                  </span>
                  {showAllergenPicker ? (
                    <ChevronUp className="w-4 h-4 text-[var(--sub)]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--sub)]" aria-hidden="true" />
                  )}
                </button>

                {showAllergenPicker && (
                  <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-2 gap-1.5 border-t border-[var(--line)]">
                    {allAllergens.map((allergen) => {
                      const checked = selectedAllergenIds.includes(allergen.allergen_id);
                      return (
                        <button
                          key={allergen.allergen_id}
                          type="button"
                          onClick={() => handleToggleAllergen(allergen.allergen_id)}
                          aria-pressed={checked}
                          className={`min-h-[40px] rounded-lg border px-2.5 text-xs font-bold flex items-center justify-between gap-1 text-left transition-colors cursor-pointer ${
                            checked
                              ? 'border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)]'
                              : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]'
                          }`}
                        >
                          <span className="truncate">{allergen.allergen_name}</span>
                          {checked && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm font-medium text-[var(--danger)]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-[var(--ink)] text-[var(--bg)] font-bold text-base hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {submitting ? '가입 처리 중...' : '회원가입 완료하기'}
            </button>
          </form>
        )}
      </div>

      {/* 샘플 계정으로 바로 체험 */}
      <section
        aria-label="샘플 계정으로 바로 체험"
        className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 space-y-2.5"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-bold text-[var(--sub)]">샘플 계정으로 바로 체험</h2>
          <span className="text-[11px] text-[var(--sub)]">누르면 비밀번호 없이 바로 로그인돼요</span>
        </div>

        {samplesLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-12 rounded-lg bg-[var(--line)] animate-pulse"
              />
            ))}
          </div>
        ) : samples.length === 0 ? (
          <p className="text-xs text-[var(--sub)]">
            샘플 회원 목록을 불러오지 못했습니다. DB 연결을 확인해 주세요.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {samples.map((account) => {
              const isBusy = demoLoadingUserId === account.user_id;
              return (
                <button
                  key={account.user_id}
                  type="button"
                  disabled={submitting || demoLoadingUserId !== null}
                  onClick={() => void handleSelectSample(account)}
                  className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 min-h-[44px] text-left hover:border-[var(--ink)] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[var(--sub)] shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[var(--ink)] truncate">
                      {account.user_name}
                      {isBusy ? ' · 로그인 중...' : ''}
                    </p>
                    <p className="text-[11px] text-[var(--sub)] truncate">{account.email}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
