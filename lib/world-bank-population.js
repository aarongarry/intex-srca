const endpoint = "https://api.worldbank.org/v2/country/SLB/indicator/SP.POP.TOTL?format=json&mrnev=1";
const cacheDuration = 24 * 60 * 60 * 1000;
const retryDelay = 5 * 60 * 1000;
let population = null;
let nextRefresh = 0;
let refresh;

async function refreshPopulation() {
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw new Error("Population request failed");
    const payload = await response.json();
    const row = payload?.[1]?.[0];
    if (!Number.isSafeInteger(row?.value) || row.value <= 0 || !/^\d{4}$/.test(row.date)) {
      throw new Error("Population response is missing a valid observation");
    }
    population = { value: row.value, year: row.date };
    nextRefresh = Date.now() + cacheDuration;
  } catch {
    // Keep the last observation and its year if the provider is temporarily unavailable.
    nextRefresh = Date.now() + retryDelay;
  }
  return population;
}

async function loadPopulation() {
  if (Date.now() < nextRefresh) return population;
  // Share the refresh across concurrent map requests.
  refresh ??= refreshPopulation().finally(() => { refresh = undefined; });
  return refresh;
}

module.exports = { loadPopulation };
