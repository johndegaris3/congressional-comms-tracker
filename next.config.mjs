export default { poweredByHeader: false, webpack(config) { config.externals.push({'node:sqlite':'commonjs node:sqlite'}); return config; } };
