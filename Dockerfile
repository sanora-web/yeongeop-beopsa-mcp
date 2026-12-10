# 영업법사 MCP 서버 (의존 패키지 없음, 비밀값은 이미지에 넣지 않는다)
#
# 다단계 빌드: 공식 node 이미지는 빌드 단계에서만 쓰고, 최종 이미지에는 node 실행 파일과
# 그것이 필요로 하는 공유 라이브러리 3개(musl, libstdc++, libgcc)만 넣는다.
# 공식 node 이미지에 들어 있는 npm/npx/corepack/yarn(= 취약점 검사에서 걸린 cross-spawn, tar)과
# 셸·패키지 관리자는 최종 이미지에 없다.
# 최종 바탕: gcr.io/distroless/static (셸·패키지 없음, 기본 사용자 nonroot 65532)

# ---- 1단계: node 실행 파일과 필요한 라이브러리 모으기 ----
FROM node:24-alpine AS node-runtime
RUN set -eux; \
    mkdir -p /runtime/lib /runtime/usr/lib /runtime/usr/local/bin /runtime/etc/ssl/certs; \
    cp -L /usr/local/bin/node /runtime/usr/local/bin/node; \
    MUSL=$(ls /lib/ld-musl-*.so.1 | head -1); MUSL=${MUSL##*/}; \
    cp -L /lib/$MUSL /runtime/lib/$MUSL; \
    ln -s $MUSL /runtime/lib/libc.$MUSL; \
    cp -L /usr/lib/libstdc++.so.6 /runtime/usr/lib/libstdc++.so.6; \
    cp -L /usr/lib/libgcc_s.so.1 /runtime/usr/lib/libgcc_s.so.1; \
    cp -L /etc/ssl/certs/ca-certificates.crt /runtime/etc/ssl/certs/ca-certificates.crt; \
    printf 'nonroot:x:65532:65532:nonroot:/:/sbin/nologin\n' > /runtime/etc/passwd; \
    printf 'nonroot:x:65532:\n' > /runtime/etc/group; \
    /runtime/lib/$MUSL --library-path /runtime/lib:/runtime/usr/lib /runtime/usr/local/bin/node -e "console.log('runtime node', process.version)"

# ---- 2단계: 최종 이미지 ----
FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=node-runtime /runtime/ /
ENV NODE_ENV=production PORT=8000 HOST=0.0.0.0
WORKDIR /app
COPY --chown=65532:65532 package.json server.js ./
COPY --chown=65532:65532 src ./src
COPY --chown=65532:65532 data ./data
USER 65532:65532
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["/usr/local/bin/node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["/usr/local/bin/node", "server.js"]
