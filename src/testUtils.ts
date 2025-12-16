import App from './app';

// Create a single app instance for testing
const app = new App();

export const getApp = () => app.getApp();

export default app;