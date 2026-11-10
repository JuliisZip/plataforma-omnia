import axios from "axios";

export const authHttp = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:3000/api",
  timeout: 10000,
  withCredentials: true,
});
const api = axios.create({ baseURL: authHttp.defaults.baseURL, timeout: 10000 });
let accessToken: string | null = null;
let refreshing: Promise<string> | null = null;
export function setAccessToken(token: string | null) { accessToken = token; }

// Reutiliza a renovação em andamento para não consumir o mesmo refresh duas vezes.
export function refreshAccessToken() {
  if (!refreshing) {
    refreshing = authHttp.post('/auth/browser/refresh').then(response => {
      accessToken = response.data.data.token;
      return accessToken!;
    }).finally(() => { refreshing = null; });
  }
  return refreshing;
}
export async function waitForRefresh() { await refreshing?.catch(() => undefined); }
api.interceptors.request.use(config => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});
api.interceptors.response.use(response => response, async error => {
  const config = error.config;
  if (error.response?.status === 401 && config && !config._retried) {
    config._retried = true;
    try {
      if (!accessToken || config.headers.Authorization === `Bearer ${accessToken}`) await refreshAccessToken();
      config.headers.Authorization = `Bearer ${accessToken}`;
      return await api(config);
    } catch (refreshError) {
      if (axios.isAxiosError(refreshError) && refreshError.response?.status === 401) {
        accessToken = null;
        window.dispatchEvent(new Event('omnia:session-expired'));
      }
      return Promise.reject(refreshError);
    }
  }
  return Promise.reject(error);
});
export default api;
