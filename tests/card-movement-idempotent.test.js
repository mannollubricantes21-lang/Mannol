import { describe, it, expect, vi, beforeEach } from "vitest";

const inserts = [];
let nextErrors = [];
vi.mock("../js/supabase.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getSupabase: async () => ({
    from: () => ({
      insert: async (row) => {
        inserts.push(row);
        return { error: nextErrors.shift() || null };
      },
    }),
  }),
}));

const { recordCardMovementForSale } = await import("../js/db.js");

const sale = {
  id: "S-1700000000-abc",
  code: "V-001",
  cardId: "11111111-1111-4111-8111-111111111111",
  paymentMethod: "TRANSFERENCIA",
  transferAmount: 50,
  currency: "USD",
  totalAmount: 50,
  userId: "pin-123",
  userName: "Vendedor",
};

describe("recordCardMovementForSale", () => {
  beforeEach(() => {
    inserts.length = 0;
    nextErrors = [];
  });

  it("envía sale_id (text) y anula user_id no-uuid", async () => {
    await recordCardMovementForSale(sale);
    expect(inserts).toHaveLength(1);
    expect(inserts[0].sale_id).toBe("S-1700000000-abc");
    expect(inserts[0].user_id).toBeNull();
  });

  it("23505 (ya registrado) cuenta como éxito, sin lanzar", async () => {
    nextErrors = [{ code: "23505", message: "duplicate key" }];
    await expect(recordCardMovementForSale(sale)).resolves.toBeUndefined();
    expect(inserts).toHaveLength(1);
  });

  it("base antigua con sale_id uuid (22P02): reintenta con sale_id null", async () => {
    nextErrors = [{ code: "22P02", message: "invalid input syntax for type uuid" }];
    await recordCardMovementForSale(sale);
    expect(inserts).toHaveLength(2);
    expect(inserts[1].sale_id).toBeNull();
  });

  it("otro error se propaga", async () => {
    nextErrors = [{ code: "42501", message: "rls" }];
    await expect(recordCardMovementForSale(sale)).rejects.toMatchObject({ code: "42501" });
  });
});
