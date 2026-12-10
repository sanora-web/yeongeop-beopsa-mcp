# 영업법사 MCP 서버 (의존 패키지 없음, 비밀값은 이미지에 넣지 않는다)
#
# 단일 단계: 검수에서 이미지 빌드까지는 성공했던 1.0.0과 같은 공식 node:20-alpine 하나만 쓴다.
# (1.0.1의 다단계 빌드는 최종 바탕이 gcr.io/distroless 였고, 플랫폼에서 "이미지 빌드 실패"로 반려됐다.)
# 공식 node 이미지에 같이 들어 있는 npm/npx/corepack/yarn 을 지운다.
# 취약점 검사에서 Critical로 걸린 cross-spawn, tar 는 npm 안에 들어 있어서 같이 사라진다.
FROM node:20-alpine
RUN rm -rf /usr/local/lib/node_modules \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
    && node --version
ENV NODE_ENV=production PORT=8000 HOST=0.0.0.0
WORKDIR /app
COPY --chown=node:node package.json server.js ./
COPY --chown=node:node src ./src
COPY --chown=node:node data ./data
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
