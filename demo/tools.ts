/** Mock tools for the demo programs (the host's toolProvider): an in-memory ticket desk. */
export interface Ticket {
  id: string;
  title: string;
  region: "emea" | "amer" | "apac";
  age: number;
  status: "open" | "pending" | "closed";
}

const seed: Ticket[] = [
  { id: "T-101", title: "Login loop on Safari", region: "emea", age: 1, status: "open" },
  { id: "T-102", title: "Invoice PDF is blank", region: "amer", age: 6, status: "open" },
  { id: "T-103", title: "Export times out", region: "apac", age: 3, status: "pending" },
  { id: "T-104", title: "Wrong currency on receipts", region: "emea", age: 8, status: "open" },
  { id: "T-105", title: "SSO setup question", region: "amer", age: 2, status: "pending" },
  { id: "T-106", title: "Dark mode contrast", region: "apac", age: 9, status: "closed" },
  { id: "T-107", title: "Webhook retries", region: "emea", age: 4, status: "open" },
  { id: "T-108", title: "CSV import drops rows", region: "amer", age: 7, status: "open" },
];

export function createDeskTools() {
  let tickets = seed.map((t) => ({ ...t }));
  const inRegion = (region: unknown) => (t: Ticket) => !region || region === "all" || t.region === region;
  return {
    async listTickets(args: Record<string, unknown>) {
      return { rows: tickets.filter(inRegion(args.region)) };
    },
    async closeTickets(args: Record<string, unknown>) {
      const minAge = Number(args.minAge ?? 5);
      let closed = 0;
      tickets = tickets.map((t) => {
        if (inRegion(args.region)(t) && t.age > minAge && t.status !== "closed") {
          closed++;
          return { ...t, status: "closed" as const };
        }
        return t;
      });
      return { closed };
    },
  };
}
