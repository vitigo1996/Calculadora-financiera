export const CurrencyService = {
  /** Consulta la tasa USD → COP en internet; devuelve null si no hay conexión o falla. */
  async fetchLiveUsdRate(): Promise<number | null> {
    try {
      const response = await fetch('https://open.er-api.com/v6/latest/USD', {
        headers: { 'Accept': 'application/json' }
      });
      if (response.ok) {
        const data = await response.json();
        if (data && data.rates && data.rates.COP) {
          return Math.round(data.rates.COP * 100) / 100;
        }
      }
    } catch (error) {
      console.warn('Error al obtener la TRM en vivo desde internet:', error);
    }
    return null;
  }
};
