import { FormEvent, useState } from "react";
import { InfoModalType, Page, panel, primary, UserAccount } from "../data/products";

interface AuthProps {
  mode: "login" | "register";
  users: UserAccount[];
  go: (page: Page, sectionId?: string) => void;
  onLoginSuccess: (user: UserAccount) => void;
  onRegisterSuccess: (user: UserAccount) => void;
  onOpenInfo: (info: InfoModalType) => void;
}

export default function Auth({
  mode,
  users,
  go,
  onLoginSuccess,
  onRegisterSuccess,
  onOpenInfo,
}: AuthProps) {
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [regError, setRegError] = useState("");

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const emailNorm = loginEmail.trim().toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === emailNorm && u.password === loginPassword);
    if (!found) {
      setLoginError("Email atau kata sandi tidak sesuai. Silakan periksa kembali.");
      return;
    }
    onLoginSuccess(found);
  };

  const handleRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    setRegError("");

    const name = regName.trim();
    const email = regEmail.trim().toLowerCase();
    const phone = regPhone.trim();

    if (!name || !email || !phone || !regPassword || !regConfirm) {
      setRegError("Mohon lengkapi semua kolom pendaftaran.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setRegError("Format email tidak valid.");
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === email)) {
      setRegError("Email sudah terdaftar. Silakan masuk atau gunakan email lain.");
      return;
    }
    if (regPassword.length < 6) {
      setRegError("Kata sandi minimal 6 karakter.");
      return;
    }
    if (regPassword !== regConfirm) {
      setRegError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    if (!agreedTerms) {
      setRegError("Anda harus menyetujui Syarat & Ketentuan untuk mendaftar.");
      return;
    }

    const newUser: UserAccount = {
      id: `usr-${Date.now()}`,
      name,
      email,
      phone,
      password: regPassword,
      role: "customer",
      joinedAt: "Hari ini",
      subscriptionPlan: "Belum berlangganan",
    };
    onRegisterSuccess(newUser);
  };

  return (
    <main className="bg-[#fbf6f0] py-12">
      <div className="mx-auto max-w-[1040px] px-6">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-stretch">
          <section className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#6b4635] to-[#362117] p-8 text-white shadow-lg">
            <div>
              <span className="inline-block rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-[#f1e7d9]">
                Kedai Kopi Nusantara
              </span>
              <h1 className="mt-5 text-3xl font-bold leading-tight">
                {mode === "login" ? "Selamat datang kembali, penikmat kopi." : "Mulai perjalanan seduh Nusantara."}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#e3d8d0]">
                Satu akun untuk mengatur jadwal langganan fresh roast, melacak pengiriman kurir, dan menyimpan alamat
                favoritmu.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-[#f1e7d9]">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-[#d9a33e]">✓</span>
                  <span>Kelola langganan &amp; tukar varian biji kopi kapan pun.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-[#d9a33e]">✓</span>
                  <span>Pantau status sangrai Senin &amp; Kamis hingga tiba di rumah.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-[#d9a33e]">✓</span>
                  <span>Akses promo khusus member dan riwayat pesanan lengkap.</span>
                </li>
              </ul>
            </div>
          </section>

          <section className={`${panel} p-7 sm:p-9`}>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#fbf6f0] p-1.5">
              <button
                type="button"
                onClick={() => {
                  setLoginError("");
                  go("login");
                }}
                className={`rounded-lg py-2.5 text-sm font-semibold transition ${
                  mode === "login" ? "bg-white text-[#5c3d2e] shadow-sm" : "text-[#8c8075]"
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegError("");
                  go("register");
                }}
                className={`rounded-lg py-2.5 text-sm font-semibold transition ${
                  mode === "register" ? "bg-white text-[#5c3d2e] shadow-sm" : "text-[#8c8075]"
                }`}
              >
                Daftar Akun
              </button>
            </div>

            {mode === "login" ? (
              <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#241812]">Masuk ke Akun</h2>
                  <p className="mt-1 text-xs text-[#8c8075]">
                    Gunakan email dan kata sandi yang terdaftar.
                  </p>
                </div>

                {loginError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700" role="alert">
                    {loginError}
                  </div>
                )}

                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold text-[#5c4f45]">
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="nama@email.com"
                    required
                    className="mt-1.5 w-full rounded-xl border border-[#eae2d9] bg-[#fbf6f0] px-4 py-2.5 text-sm text-[#241812]"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-semibold text-[#5c4f45]">
                    Kata Sandi
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    required
                    className="mt-1.5 w-full rounded-xl border border-[#eae2d9] bg-[#fbf6f0] px-4 py-2.5 text-sm text-[#241812]"
                  />
                </div>

                <button type="submit" className={`${primary} w-full`}>
                  Masuk Sekarang
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#241812]">Buat Akun Pelanggan</h2>
                  <p className="mt-1 text-xs text-[#8c8075]">
                    Daftar gratis untuk mulai berlangganan dan berbelanja biji kopi.
                  </p>
                </div>

                {regError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700" role="alert">
                    {regError}
                  </div>
                )}

                <div>
                  <label htmlFor="reg-name" className="block text-xs font-semibold text-[#5c4f45]">
                    Nama Lengkap
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Contoh: Rian Pratama"
                    required
                    className="mt-1.5 w-full rounded-xl border border-[#eae2d9] bg-[#fbf6f0] px-4 py-2.5 text-sm text-[#241812]"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-semibold text-[#5c4f45]">
                      Email
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="nama@email.com"
                      required
                      className="mt-1.5 w-full rounded-xl border border-[#eae2d9] bg-[#fbf6f0] px-4 py-2.5 text-sm text-[#241812]"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#5c4f45]">
                      No. HP / WhatsApp
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0812-xxxx-xxxx"
                      required
                      className="mt-1.5 w-full rounded-xl border border-[#eae2d9] bg-[#fbf6f0] px-4 py-2.5 text-sm text-[#241812]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-password" className="block text-xs font-semibold text-[#5c4f45]">
                      Kata Sandi
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min. 6 karakter"
                      required
                      className="mt-1.5 w-full rounded-xl border border-[#eae2d9] bg-[#fbf6f0] px-4 py-2.5 text-sm text-[#241812]"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-semibold text-[#5c4f45]">
                      Konfirmasi Sandi
                    </label>
                    <input
                      id="reg-confirm"
                      type="password"
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      required
                      className="mt-1.5 w-full rounded-xl border border-[#eae2d9] bg-[#fbf6f0] px-4 py-2.5 text-sm text-[#241812]"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#5c4f45]">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                    className="mt-0.5 accent-[#5c3d2e]"
                  />
                  <span>
                    Saya menyetujui{" "}
                    <button
                      type="button"
                      onClick={() => onOpenInfo("terms")}
                      className="font-semibold text-[#5c3d2e] underline"
                    >
                      Syarat &amp; Ketentuan
                    </button>{" "}
                    Kedai Kopi Nusantara.
                  </span>
                </label>

                <button type="submit" className={`${primary} w-full`}>
                  Daftar Akun
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
