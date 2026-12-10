import { FormEvent, useState } from "react";
import {
  ASSET_BASE,
  formatRupiah,
  OrderSummary,
  Page,
  panel,
  primary,
  ProductItem,
  secondary,
  UserAccount,
} from "../data/products";

type AdminTab = "Ringkasan" | "Kelola Pesanan" | "Kelola Produk" | "Pelanggan";

interface AdminProps {
  currentUser: UserAccount;
  products: ProductItem[];
  orders: OrderSummary[];
  users: UserAccount[];
  onUpdateOrderStatus: (orderId: string, status: OrderSummary["status"]) => void;
  onAddProduct: (product: ProductItem) => void;
  onUpdateProductPrice: (productId: string, price: number) => void;
  onDeleteProduct: (productId: string) => void;
  onLogout: () => void;
  go: (page: Page, sectionId?: string) => void;
}

const ADMIN_TABS: (AdminTab | "Keluar")[] = [
  "Ringkasan",
  "Kelola Pesanan",
  "Kelola Produk",
  "Pelanggan",
  "Keluar",
];

const STATUS_BADGE: Record<OrderSummary["status"], string> = {
  Diproses: "bg-[#fff4d7] text-[#9c6b20]",
  Dikirim: "bg-[#e8f0fe] text-[#2952a3]",
  Selesai: "bg-[#e5f2e8] text-[#2e7e4f]",
};

export default function Admin({
  currentUser,
  products,
  orders,
  users,
  onUpdateOrderStatus,
  onAddProduct,
  onUpdateProductPrice,
  onDeleteProduct,
  onLogout,
  go,
}: AdminProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("Ringkasan");
  const [orderFilter, setOrderFilter] = useState<"Semua" | OrderSummary["status"]>("Semua");

  const [addingProduct, setAddingProduct] = useState(false);
  const [newName, setNewName] = useState("");
  const [newOrigin, setNewOrigin] = useState("");
  const [newRoast, setNewRoast] = useState<ProductItem["roast"]>("Medium");
  const [newCategory, setNewCategory] = useState<ProductItem["category"]>("Single Origin");
  const [newPrice, setNewPrice] = useState("125000");
  const [newProcess, setNewProcess] = useState("Washed");
  const [newAltitude, setNewAltitude] = useState("1.400 mdpl");
  const [newDesc, setNewDesc] = useState("");

  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState("");

  const customers = users.filter((u) => u.role === "customer");
  const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
  const filteredOrders = orderFilter === "Semua" ? orders : orders.filter((o) => o.status === orderFilter);

  const handleNavClick = (item: AdminTab | "Keluar") => {
    if (item === "Keluar") {
      onLogout();
      return;
    }
    setActiveTab(item);
  };

  const handleCreateProduct = (e: FormEvent) => {
    e.preventDefault();
    const parsedPrice = Number(newPrice);
    if (!newName.trim() || !newOrigin.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) return;

    const id = `${newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;

    onAddProduct({
      id,
      name: newName.trim(),
      origin: newOrigin.trim(),
      roast: newRoast,
      category: newCategory,
      price: parsedPrice,
      image: "c9794.png",
      description:
        newDesc.trim() ||
        `Biji kopi ${newName.trim()} dari ${newOrigin.trim()} dengan proses ${newProcess} dan karakter rasa seimbang.`,
      process: newProcess.trim() || "Washed",
      altitude: newAltitude.trim() || "1.400 mdpl",
      roastDate: "12 September 2026",
    });

    setNewName("");
    setNewOrigin("");
    setNewPrice("125000");
    setNewDesc("");
    setAddingProduct(false);
  };

  return (
    <main className="bg-[#fbf6f0]">
      <div className="mx-auto max-w-[1312px] px-6 py-10">
        <p className="text-sm text-[#8c8075]">
          <button onClick={() => go("home")} className="hover:underline">
            Beranda
          </button>
          　/　Dasbor Admin　/　{activeTab}
        </p>
        <h1 className="mt-3 text-4xl font-bold">Dasbor Admin</h1>
        <p className="mt-2 text-[#5c4f45]">
          Kelola pesanan pelanggan, katalog biji kopi Nusantara, dan data member.
        </p>

        <div className="mt-7 grid gap-7 lg:grid-cols-[260px_1fr]">
          <aside className="space-y-5">
            <div className={`${panel} p-6 text-center`}>
              <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#5c3d2e] text-xl font-bold text-white">
                AD
              </span>
              <b className="mt-4 block">{currentUser.name}</b>
              <small className="text-[#8c8075]">{currentUser.email}</small>
              <span className="mx-auto mt-3 block w-fit rounded-full bg-[#fff4d7] px-3 py-1.5 text-[10px] font-bold text-[#9c6b20]">
                ADMIN ROASTERY
              </span>
            </div>

            <nav className={`${panel} p-4`} aria-label="Menu admin">
              {ADMIN_TABS.map((tab) => (
                <button
                  key={tab}
                  onClick={() => handleNavClick(tab)}
                  className={`block w-full rounded-lg px-4 py-3 text-left text-sm ${
                    activeTab === tab ? "bg-[#fbf6f0] font-semibold text-[#5c3d2e]" : "text-[#5c4f45]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </nav>
          </aside>

          <div className="space-y-6">
            {activeTab === "Ringkasan" && (
              <>
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    { label: "Total Pendapatan", value: formatRupiah(totalRevenue) },
                    { label: "Total Pesanan", value: `${orders.length} pesanan` },
                    { label: "Pelanggan Terdaftar", value: `${customers.length} akun` },
                    { label: "Produk Aktif", value: `${products.length} varian` },
                  ].map((kpi) => (
                    <div key={kpi.label} className={`${panel} p-6`}>
                      <small className="block text-xs text-[#8c8075]">{kpi.label}</small>
                      <b className="mt-2 block text-xl text-[#5c3d2e]">{kpi.value}</b>
                    </div>
                  ))}
                </div>

                <section className={`${panel} overflow-hidden`}>
                  <div className="flex items-center justify-between p-5">
                    <b>Pesanan Terbaru</b>
                    <button
                      onClick={() => setActiveTab("Kelola Pesanan")}
                      className="text-sm font-semibold text-[#5c3d2e] hover:underline"
                    >
                      Kelola semua
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left text-sm">
                      <thead className="bg-[#fbf6f0]">
                        <tr>
                          {["No. Pesanan", "Pelanggan", "Tanggal", "Total", "Status"].map((h) => (
                            <th key={h} className="p-4">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {orders.slice(0, 5).map((order) => (
                          <tr key={order.id} className="border-t border-[#eae2d9]">
                            <td className="p-4 font-semibold">{order.id}</td>
                            <td>{order.customerName ?? "Pelanggan"}</td>
                            <td>{order.date}</td>
                            <td>{formatRupiah(order.total)}</td>
                            <td>
                              <select
                                value={order.status}
                                onChange={(e) =>
                                  onUpdateOrderStatus(order.id, e.target.value as OrderSummary["status"])
                                }
                                aria-label={`Ubah status pesanan ${order.id}`}
                                className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_BADGE[order.status]}`}
                              >
                                <option value="Diproses">Diproses</option>
                                <option value="Dikirim">Dikirim</option>
                                <option value="Selesai">Selesai</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {activeTab === "Kelola Pesanan" && (
              <section className={`${panel} overflow-hidden`}>
                <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <b>Daftar Semua Pesanan ({filteredOrders.length})</b>
                  <div className="flex flex-wrap gap-2">
                    {(["Semua", "Diproses", "Dikirim", "Selesai"] as const).map((status) => (
                      <button
                        key={status}
                        onClick={() => setOrderFilter(status)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                          orderFilter === status ? "bg-[#5c3d2e] text-white" : "bg-[#fbf6f0] text-[#5c4f45]"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-[#fbf6f0]">
                      <tr>
                        {["No. Pesanan", "Pelanggan", "Tanggal", "Kurir", "Total", "Status"].map((h) => (
                          <th key={h} className="p-4">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="border-t border-[#eae2d9]">
                          <td className="p-4 font-semibold">{order.id}</td>
                          <td>{order.customerName ?? "Pelanggan"}</td>
                          <td>{order.date}</td>
                          <td>{order.shippingLabel}</td>
                          <td>{formatRupiah(order.total)}</td>
                          <td>
                            <select
                              value={order.status}
                              onChange={(e) =>
                                onUpdateOrderStatus(order.id, e.target.value as OrderSummary["status"])
                              }
                              aria-label={`Ubah status pesanan ${order.id}`}
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_BADGE[order.status]}`}
                            >
                              <option value="Diproses">Diproses</option>
                              <option value="Dikirim">Dikirim</option>
                              <option value="Selesai">Selesai</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {activeTab === "Kelola Produk" && (
              <section className={`${panel} p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Katalog Produk ({products.length})</h2>
                    <p className="text-xs text-[#8c8075]">Tambah varian baru, ubah harga, atau hapus produk.</p>
                  </div>
                  <button onClick={() => setAddingProduct(!addingProduct)} className={primary}>
                    {addingProduct ? "Tutup Form" : "+ Tambah Produk"}
                  </button>
                </div>

                {addingProduct && (
                  <form
                    onSubmit={handleCreateProduct}
                    className="mt-5 space-y-3 rounded-xl border border-[#eae2d9] bg-[#fbf6f0] p-5"
                  >
                    <b className="block text-sm">Tambah Varian Kopi Baru</b>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Nama kopi (mis. Mandailing Gold)"
                        required
                        className="rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                      />
                      <input
                        value={newOrigin}
                        onChange={(e) => setNewOrigin(e.target.value)}
                        placeholder="Asal daerah (mis. Sumatera Utara)"
                        required
                        className="rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                      />
                      <select
                        value={newRoast}
                        onChange={(e) => setNewRoast(e.target.value as ProductItem["roast"])}
                        className="rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                      >
                        <option value="Light">Light Roast</option>
                        <option value="Medium">Medium Roast</option>
                        <option value="Dark">Dark Roast</option>
                      </select>
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value as ProductItem["category"])}
                        className="rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                      >
                        <option value="Single Origin">Single Origin</option>
                        <option value="Blend">Blend</option>
                      </select>
                      <input
                        type="number"
                        min={10000}
                        step={1000}
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        placeholder="Harga dasar 200 gr"
                        required
                        className="rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                      />
                      <input
                        value={newProcess}
                        onChange={(e) => setNewProcess(e.target.value)}
                        placeholder="Proses (Washed / Natural / Honey)"
                        className="rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <input
                      value={newAltitude}
                      onChange={(e) => setNewAltitude(e.target.value)}
                      placeholder="Ketinggian (mis. 1.400 mdpl)"
                      className="w-full rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                    />
                    <textarea
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="Deskripsi singkat profil rasa..."
                      rows={2}
                      className="w-full rounded-lg border border-[#eae2d9] bg-white px-3 py-2 text-sm"
                    />
                    <div className="flex gap-2">
                      <button type="submit" className={primary}>
                        Simpan Produk
                      </button>
                      <button type="button" onClick={() => setAddingProduct(false)} className={secondary}>
                        Batal
                      </button>
                    </div>
                  </form>
                )}

                <div className="mt-5 divide-y divide-[#eae2d9]">
                  {products.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                      <div className="flex items-center gap-3">
                        <img src={ASSET_BASE + p.image} alt={p.name} className="size-12 rounded-lg object-cover" />
                        <div>
                          <b className="block text-sm">{p.name}</b>
                          <small className="text-[#8c8075]">
                            {p.origin} · {p.roast} · {p.category}
                          </small>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {editingPriceId === p.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={10000}
                              step={1000}
                              value={draftPrice}
                              onChange={(e) => setDraftPrice(e.target.value)}
                              className="w-28 rounded-lg border border-[#eae2d9] px-2.5 py-1.5 text-sm"
                            />
                            <button
                              onClick={() => {
                                const val = Number(draftPrice);
                                if (Number.isFinite(val) && val > 0) {
                                  onUpdateProductPrice(p.id, val);
                                }
                                setEditingPriceId(null);
                              }}
                              className="text-xs font-semibold text-[#2e7e4f] hover:underline"
                            >
                              Simpan
                            </button>
                          </div>
                        ) : (
                          <>
                            <b className="text-sm text-[#5c3d2e]">{formatRupiah(p.price)}</b>
                            <button
                              onClick={() => {
                                setEditingPriceId(p.id);
                                setDraftPrice(String(p.price));
                              }}
                              className="text-xs font-semibold text-[#5c3d2e] hover:underline"
                            >
                              Ubah Harga
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => onDeleteProduct(p.id)}
                          className="text-xs font-semibold text-red-600 hover:underline"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {activeTab === "Pelanggan" && (
              <section className={`${panel} overflow-hidden`}>
                <div className="p-5">
                  <b>Daftar Pelanggan ({customers.length})</b>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="bg-[#fbf6f0]">
                      <tr>
                        {["Nama", "Email", "No. HP", "Paket Langganan", "Bergabung"].map((h) => (
                          <th key={h} className="p-4">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {customers.map((c) => (
                        <tr key={c.id} className="border-t border-[#eae2d9]">
                          <td className="p-4 font-semibold">{c.name}</td>
                          <td>{c.email}</td>
                          <td>{c.phone}</td>
                          <td>
                            <span className="rounded-full bg-[#f1e7d9] px-3 py-1 text-xs font-semibold text-[#5c3d2e]">
                              {c.subscriptionPlan ?? "Belum berlangganan"}
                            </span>
                          </td>
                          <td>{c.joinedAt}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
