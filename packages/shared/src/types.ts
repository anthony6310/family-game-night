/** Shape of the server's GET /health response. Both sides import this, so they can't drift. */
export interface HealthResponse {
  status: 'ok';
  time: string;
}
