export interface PartyRecord {
  id: string;
  name: string;
  salesGroup: string;
  owner: string;
  ownerStatus: string;
  state: string;
  area: string;
  registerEntries: number;
  latitude: number | null;
  longitude: number | null;
  sourceNote: string;
  /** From the debtors list. */
  gstin: string;
  debtorSalesPerson: string;
  buyerAddress: string;
  inDebtors: boolean;
}

export function validateParty(value: unknown): PartyRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected a party object.');
  const p = value as Record<string, unknown>;
  function text(key: string, max: number, fallback = '') {
    const value = p[key] === undefined ? fallback : p[key];
    if (typeof value !== 'string' || value.length > max)
      throw new Error(`Invalid ${key} (max ${max} characters).`);
    return value.trim();
  }
  const id = text('id', 100),
    name = text('name', 300),
    salesGroup = text('salesGroup', 160);
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id))
    throw new Error('Party ID must contain only letters, numbers, underscores or hyphens.');
  if (!name || !salesGroup) throw new Error('Party name and sales group are required.');
  const registerEntries = p.registerEntries === undefined ? 0 : p.registerEntries;
  if (
    typeof registerEntries !== 'number' ||
    !Number.isSafeInteger(registerEntries) ||
    registerEntries < 0
  )
    throw new Error('Register entries must be a non-negative whole number.');
  function coordinate(key: string, max: number) {
    const value = p[key];
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > max)
      throw new Error(`Invalid ${key}.`);
    return value;
  }
  const gstin = text('gstin', 40).replace(/\s+/g, '').toUpperCase();
  if (gstin && !/^[0-9A-Z]{15}$/.test(gstin))
    throw new Error('GSTIN must be 15 letters/digits, or left blank.');
  const inDebtors = p.inDebtors === undefined ? false : p.inDebtors;
  if (typeof inDebtors !== 'boolean') throw new Error('In debtors must be yes or no.');
  const latitude = coordinate('latitude', 90),
    longitude = coordinate('longitude', 180);
  if ((latitude === null) !== (longitude === null))
    throw new Error('Supply both latitude and longitude, or leave both blank.');
  return {
    id,
    name,
    salesGroup,
    registerEntries,
    latitude,
    longitude,
    owner: text('owner', 160, 'Unassigned'),
    ownerStatus: text('ownerStatus', 500, 'Needs confirmation'),
    state: text('state', 100),
    area: text('area', 300),
    sourceNote: text('sourceNote', 2000),
    gstin,
    debtorSalesPerson: text('debtorSalesPerson', 160),
    buyerAddress: text('buyerAddress', 1000),
    inDebtors,
  };
}

/** RFC 4180-style CSV: handles quoted commas, escaped quotes and multiline cells. */
export function parseCsv(text: string): string[][] {
  if (text.length > 1_000_000) throw new Error('CSV must be under 1 MB.');
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(field);
      field = '';
      if (c === '\n') {
        if (row.some((x) => x.trim())) rows.push(row);
        row = [];
      }
    } else if (c !== '\r') field += c;
  }
  if (quoted) throw new Error('CSV has an unclosed quoted cell.');
  row.push(field);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export function partiesFromCsv(text: string): PartyRecord[] {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('CSV needs column headers and party rows.');
  if (rows.length > 2501) throw new Error('Import at most 2500 parties at a time.');
  const normalize = (s: string) =>
    s
      .replace(/^\uFEFF/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  const headers = rows[0].map(normalize);
  const aliases = {
    id: ['id', 'partyid'],
    name: ['name', 'originalregisterlabel', 'registerparty', 'canonicalpartybranch'],
    salesGroup: ['salesgroup', 'salespersondebtors', 'salespersondebtorssource', 'salesperson'],
    owner: ['owner', 'effectiveowner'],
    ownerStatus: ['ownerstatus', 'ownershipstatus'],
    state: ['state'],
    area: ['area', 'areafromownerlist'],
    registerEntries: ['registerentries', 'entries'],
    latitude: ['latitude', 'lat'],
    longitude: ['longitude', 'lon', 'lng'],
    sourceNote: ['sourcenote', 'debtorssourcekey', 'sourcekeys'],
    gstin: ['gstin', 'gstinuin', 'gstno'],
    debtorSalesPerson: ['debtorsalesperson', 'debtorssalesperson'],
    buyerAddress: ['buyeraddress', 'address'],
    inDebtors: ['indebtors', 'indebtorslist'],
  };
  const seen = new Set<string>();
  return rows.slice(1).map((row, i) => {
    const input: Record<string, unknown> = {};
    for (const [key, choices] of Object.entries(aliases)) {
      const index = headers.findIndex((header) => choices.includes(header));
      const value = index >= 0 ? (row[index] || '').trim() : '';
      if (['latitude', 'longitude'].includes(key)) input[key] = value === '' ? null : Number(value);
      else if (key === 'registerEntries') input[key] = value === '' ? 0 : Number(value);
      else if (key === 'inDebtors') input[key] = /^(y|yes|true|1)$/i.test(value);
      else if (value) input[key] = value;
    }
    try {
      const party = validateParty(input);
      if (seen.has(party.id)) throw new Error(`Duplicate party ID ${party.id}.`);
      seen.add(party.id);
      return party;
    } catch (error) {
      throw new Error(`CSV record ${i + 2}: ${(error as Error).message}`);
    }
  });
}

export function partyToRow(p: PartyRecord) {
  return {
    id: p.id,
    name: p.name,
    sales_group: p.salesGroup,
    owner: p.owner,
    owner_status: p.ownerStatus,
    state: p.state,
    area: p.area,
    register_entries: p.registerEntries,
    latitude: p.latitude,
    longitude: p.longitude,
    source_note: p.sourceNote,
    gstin: p.gstin,
    debtor_sales_person: p.debtorSalesPerson,
    buyer_address: p.buyerAddress,
    in_debtors: p.inDebtors,
  };
}

export function rowToParty(p: ReturnType<typeof partyToRow>): PartyRecord {
  return {
    id: p.id,
    name: p.name,
    salesGroup: p.sales_group,
    owner: p.owner,
    ownerStatus: p.owner_status,
    state: p.state,
    area: p.area,
    registerEntries: p.register_entries,
    latitude: p.latitude,
    longitude: p.longitude,
    sourceNote: p.source_note,
    gstin: p.gstin ?? '',
    debtorSalesPerson: p.debtor_sales_person ?? '',
    buyerAddress: p.buyer_address ?? '',
    inDebtors: p.in_debtors ?? false,
  };
}
