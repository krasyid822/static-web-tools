"""Simulasi & Verifikasi Trivium 288-bit (Standar eSTREAM).

Spesifikasi:
- State internal 288-bit:
  - Register A: s[0..92]   (93 bit)
  - Register B: s[93..176] (84 bit)
  - Register C: s[177..287](111 bit)
- Input: Key 80-bit (10 byte, LSB-first per byte) dan IV 80-bit (10 byte, LSB-first per byte).
- Inisialisasi: 1152 putaran (4 x 288) tanpa output.
"""


class Trivium:
    def __init__(self, key: bytes, iv: bytes) -> None:
        if len(key) != 10 or len(iv) != 10:
            raise ValueError("Key dan IV harus tepat 10 byte (80 bit).")

        self.s = [0] * 288

        # Muat Key (LSB-first per byte) ke s[0..79]
        for i in range(10):
            for b in range(8):
                self.s[i * 8 + b] = (key[i] >> b) & 1

        # Muat IV (LSB-first per byte) ke s[93..172]
        for i in range(10):
            for b in range(8):
                self.s[93 + i * 8 + b] = (iv[i] >> b) & 1

        # 3 bit terakhir Register C bernilai 1
        self.s[285] = 1
        self.s[286] = 1
        self.s[287] = 1

        # Fase inisialisasi: 1152 putaran tanpa menghasilkan output
        for _ in range(1152):
            self._step()

    def _step(self) -> tuple[int, int, int, int]:
        s = self.s
        t1 = s[65] ^ s[92]
        t2 = s[161] ^ s[176]
        t3 = s[242] ^ s[287]

        z = t1 ^ t2 ^ t3

        t1_new = t1 ^ (s[90] & s[91]) ^ s[170]
        t2_new = t2 ^ (s[174] & s[175]) ^ s[263]
        t3_new = t3 ^ (s[285] & s[286]) ^ s[68]

        # Geser Register A (0..92), masukkan t3_new di s[0]
        s[1:93] = s[0:92]
        s[0] = t3_new

        # Geser Register B (93..176), masukkan t1_new di s[93]
        s[94:177] = s[93:176]
        s[93] = t1_new

        # Geser Register C (177..287), masukkan t2_new di s[177]
        s[178:288] = s[177:287]
        s[177] = t2_new

        return t1, t2, t3, z

    def next_bit(self) -> int:
        _, _, _, z = self._step()
        return z

    def generate_bytes(self, num_bytes: int) -> bytes:
        out = bytearray()
        for _ in range(num_bytes):
            byte_val = 0
            for b in range(8):
                byte_val |= self.next_bit() << b
            out.append(byte_val)
        return bytes(out)


def run_estream_test_vector() -> None:
    key = bytes(10)  # 0x00000000000000000000
    iv = bytes(10)   # 0x00000000000000000000

    # 1. Trace 16 bit pertama setelah 1152 putaran inisialisasi
    triv_trace = Trivium(key, iv)
    print("=== TRACE TRIVIUM (Test Vector eSTREAM: Key = 0, IV = 0) ===")
    print(f"{'i':>2} | {'t1':<3} | {'t2':<3} | {'t3':<3} | {'z_i (t1^t2^t3)':<14}")
    print("-" * 38)
    bits_16 = []
    for i in range(1, 17):
        t1, t2, t3, z = triv_trace._step()
        bits_16.append(z)
        print(f"{i:>2} | {t1:<3} | {t2:<3} | {t3:<3} | {z:<14}")
    print("-" * 38)
    print(f"16 bit keystream pertama: {''.join(str(b) for b in bits_16)}\n")

    # 2. Verifikasi 16 byte pertama (LSB-first per byte)
    triv_bytes = Trivium(key, iv)
    ks_bytes = triv_bytes.generate_bytes(16)
    expected_8 = "fbe0bf265859051b"
    actual_8 = ks_bytes[:8].hex()
    print(f"16 byte keystream (hex) : {ks_bytes.hex()}")
    print(f"8 byte pertama (hex)    : {actual_8} (expected: {expected_8})")
    assert actual_8 == expected_8, f"Mismatch! {actual_8} != {expected_8}"

    # 3. Demonstrasi enkripsi & dekripsi teks pendek ("TRPL")
    plaintext = b"TRPL"
    triv_enc = Trivium(key, iv)
    ks_msg = triv_enc.generate_bytes(len(plaintext))
    ciphertext = bytes(p ^ k for p, k in zip(plaintext, ks_msg))

    triv_dec = Trivium(key, iv)
    ks_dec = triv_dec.generate_bytes(len(ciphertext))
    decrypted = bytes(c ^ k for c, k in zip(ciphertext, ks_dec))

    print("\n=== ENKRIPSI & DEKRIPSI TEKS ('TRPL') ===")
    print(f"Plaintext  : {plaintext.decode()} (hex: {plaintext.hex()})")
    print(f"Keystream  : {ks_msg.hex()}")
    print(f"Ciphertext : {ciphertext.hex()}")
    print(f"Dekripsi   : {decrypted.decode()} (hex: {decrypted.hex()})")
    assert decrypted == plaintext, "Dekripsi Trivium gagal!"


if __name__ == "__main__":
    run_estream_test_vector()
