// Credentials exist only in the dev-server process. Never expose this server on the network.
export default {
  '/relay/**': {
    target: 'http://127.0.0.1:5080',
    secure: false,
    changeOrigin: true,
    rewrite: path => path.replace(/^\/relay/, ''),
    configure: proxy => {
      proxy.on('proxyReq', proxyReq => {
        proxyReq.removeHeader('authorization');
        const credential = process.env.SWARM_RELAY_OPERATOR;
        if (credential) proxyReq.setHeader('authorization', `Bearer ${credential}`);
      });
    },
  },
};
