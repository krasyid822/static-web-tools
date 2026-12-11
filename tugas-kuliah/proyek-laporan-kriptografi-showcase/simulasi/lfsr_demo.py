"""Simulasi & Verifikasi LFSR 4-bit (Polinomial Primitif: x^4 + x + 1).

Konvensi:
- Register 4-bit: (s3, s2, s1, s0) dengan seed awal 1011.
- Output bit z_t = s0 (bit paling kanan).
- Feedback bit f_t = s3 XOR s0 (tap pada x^4 dan x^1).
- Pergeseran ke kanan: state baru = (f_t, s3, s2, s1).
"""


def lfsr_step(state: list[int]) -> tuple[list[int], int, int]:
    """Lakukan 1 langkah LFSR dan kembalikan (state_baru, feedback_bit, output_bit)."""
    s3, s2, s1, s0 = state
    output_bit = s0
    feedback_bit = s3 ^ s0
    new_state = [feedback_bit, s3, s2, s1]
    return new_state, feedback_bit, output_bit


def run_lfsr_trace(seed: str = "1011", steps: int = 15) -> list[int]:
    """Jalankan LFSR sebanyak `steps` langkah dan cetak tabel trace."""
    state = [int(b) for b in seed]
    keystream: list[int] = []

    print("=== TRACE LFSR 4-BIT (x^4 + x + 1, Seed = 1011) ===")
    print(f"{'t':>2} | {'State (s3 s2 s1 s0)':<19} | {'Feedback (s3^s0)':<16} | {'Output z_t':<10}")
    print("-" * 57)

    for t in range(1, steps + 1):
        state_str = "".join(str(b) for b in state)
        new_state, fb, out = lfsr_step(state)
        keystream.append(out)
        print(f"{t:>2} | {state_str:<19} | {fb:<16} | {out:<10}")
        state = new_state

    final_state_str = "".join(str(b) for b in state)
    print("-" * 57)
    print(f"State setelah {steps} langkah: {final_state_str} (kembali ke seed awal = {final_state_str == seed})")
    print(f"Keystream {steps} bit: {''.join(str(b) for b in keystream)}\n")
    return keystream


def demo_ascii_xor(char: str, keystream: list[int]) -> None:
    """Demonstrasi enkripsi & dekripsi 1 karakter ASCII (8-bit) dengan keystream LFSR."""
    ascii_val = ord(char)
    plaintext_bits = [int(b) for b in format(ascii_val, "08b")]
    ks_8 = keystream[:8]
    ciphertext_bits = [p ^ k for p, k in zip(plaintext_bits, ks_8)]
    decrypted_bits = [c ^ k for c, k in zip(ciphertext_bits, ks_8)]

    pt_str = "".join(str(b) for b in plaintext_bits)
    ks_str = "".join(str(b) for b in ks_8)
    ct_str = "".join(str(b) for b in ciphertext_bits)
    dec_str = "".join(str(b) for b in decrypted_bits)
    dec_char = chr(int(dec_str, 2))

    print(f"=== ENKRIPSI & DEKRIPSI ASCII ('{char}') ===")
    print(f"Plaintext ('{char}' / 0x{ascii_val:02X}) : {pt_str}")
    print(f"Keystream (8 bit awal)    : {ks_str}")
    print(f"Ciphertext (P XOR K)      : {ct_str} (0x{int(ct_str, 2):02X})")
    print(f"Dekripsi (C XOR K)        : {dec_str} ('{dec_char}')")
    assert decrypted_bits == plaintext_bits, "Dekripsi gagal!"


if __name__ == "__main__":
    ks = run_lfsr_trace(seed="1011", steps=15)
    demo_ascii_xor("A", ks)
