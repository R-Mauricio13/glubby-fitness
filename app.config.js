// app.json holds the whole config. This only adds the web app's subpath when scripts/build-site.mjs builds it for
// GitHub Pages (https://r-mauricio13.github.io/glubby-fitness/app/); Android builds never set GLUBBY_WEB_BASE.
module.exports = ({ config }) =>
  process.env.GLUBBY_WEB_BASE
    ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.GLUBBY_WEB_BASE } }
    : config;
