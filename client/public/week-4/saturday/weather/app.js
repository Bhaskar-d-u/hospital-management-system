const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const WEATHER_CODES = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

const form = document.querySelector('#weather-form');
const cityInput = document.querySelector('#city-input');
const searchButton = document.querySelector('#search-button');
const weatherStatus = document.querySelector('#weather-status');
const weatherCard = document.querySelector('#weather-card');
const locationName = document.querySelector('#location-name');
const condition = document.querySelector('#condition');
const temperature = document.querySelector('#temperature');
const feelsLike = document.querySelector('#feels-like');
const humidity = document.querySelector('#humidity');
const wind = document.querySelector('#wind');
const localTime = document.querySelector('#local-time');

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function getWeatherDescription(code) {
  return WEATHER_CODES[code] ?? 'Unknown conditions';
}

function createRequestUrl(baseUrl, params) {
  const url = new URL(baseUrl);
  url.search = new URLSearchParams(params).toString();
  return url;
}

async function getLocation(city) {
  const url = createRequestUrl(GEOCODING_URL, {
    name: city,
    count: '1',
    language: 'en',
    format: 'json',
  });
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`City search failed with status ${response.status}.`);
  }

  const data = await response.json();
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new TypeError('The city search returned an unexpected response.');
  }
  if (data.results === undefined || data.results === null) {
    throw new Error(`No city named "${city}" was found.`);
  }
  if (!Array.isArray(data.results)) {
    throw new TypeError('The city search returned an unexpected response.');
  }

  const location = data.results[0];
  if (!location) {
    throw new Error(`No city named "${city}" was found.`);
  }
  if (
    typeof location.name !== 'string' ||
    !isNumber(location.latitude) ||
    !isNumber(location.longitude)
  ) {
    throw new TypeError('The city result is missing its name or coordinates.');
  }

  return location;
}

async function getCurrentWeather(location) {
  const url = createRequestUrl(FORECAST_URL, {
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',
    timezone: 'auto',
  });
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Weather request failed with status ${response.status}.`);
  }

  const data = await response.json();
  const current = data?.current;
  const units = data?.current_units;
  if (
    !current ||
    !units ||
    !isNumber(current.temperature_2m) ||
    !isNumber(current.apparent_temperature) ||
    !isNumber(current.relative_humidity_2m) ||
    !isNumber(current.weather_code) ||
    !isNumber(current.wind_speed_10m) ||
    typeof current.time !== 'string'
  ) {
    throw new TypeError('The weather response is missing current conditions.');
  }

  return { current, units };
}

function renderWeather(location, weather) {
  const { current, units } = weather;
  const place = [location.name, location.admin1, location.country]
    .filter((part) => typeof part === 'string' && part.length > 0)
    .join(', ');

  locationName.textContent = place;
  condition.textContent = getWeatherDescription(current.weather_code);
  temperature.textContent = `${current.temperature_2m}${units.temperature_2m}`;
  feelsLike.textContent = `${current.apparent_temperature}${units.apparent_temperature}`;
  humidity.textContent = `${current.relative_humidity_2m}${units.relative_humidity_2m}`;
  wind.textContent = `${current.wind_speed_10m} ${units.wind_speed_10m}`;
  localTime.textContent = current.time.replace('T', ' ');
  weatherCard.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const city = cityInput.value.trim();
  if (!city) {
    weatherStatus.textContent = 'Enter a city name to search.';
    return;
  }

  searchButton.disabled = true;
  searchButton.textContent = 'Loading...';
  weatherStatus.textContent = `Searching weather for ${city}...`;
  weatherCard.hidden = true;

  try {
    const location = await getLocation(city);
    const weather = await getCurrentWeather(location);
    renderWeather(location, weather);
    weatherStatus.textContent = `Current conditions for ${location.name}.`;
  } catch (error) {
    weatherStatus.textContent = `Could not load weather: ${getErrorMessage(error)}`;
  } finally {
    searchButton.disabled = false;
    searchButton.textContent = 'Get weather';
  }
});
