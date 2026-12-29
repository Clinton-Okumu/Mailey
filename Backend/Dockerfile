# Multi-stage build: golang:alpine -> scratch (~15-20 MB RAM runtime)
FROM golang:1.27.5-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa AS builder

WORKDIR /src

RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -S mailey -g 10001 \
    && adduser -S mailey -u 10001 -G mailey

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/mailey .

FROM scratch

COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=builder /usr/share/zoneinfo /usr/share/zoneinfo
COPY --from=builder /out/mailey /mailey

EXPOSE 8080

USER 10001:10001

ENTRYPOINT ["/mailey"]
