// Server-side credential: never expose through NEXT_PUBLIC_ or request URLs.
export function apiDataGovConfigured(): boolean {
 const key = process.env.API_DATA_GOV_KEY?.trim();
 return Boolean(key && key !== 'PASTE_HERE');
}

export function apiDataGovKey(): string {
 if (!apiDataGovConfigured()) throw new Error('Set API_DATA_GOV_KEY in .env and restart the server. Official roster retrieval does not require a key.');
 return process.env.API_DATA_GOV_KEY!.trim();
}
