# The released KROMA server as it is, with films under a free licence. A layer for each film:
# Cloudflare's registry gives up on one of 2 GB.
ARG FILMS
FROM ${FILMS} AS films

FROM ghcr.io/kromatv/kroma:stable
COPY --from=films /films/movies/Big* /films/movies/
COPY --from=films /films/movies/Cosmos* /films/movies/
COPY --from=films /films/movies/Elephants* /films/movies/
COPY --from=films /films/movies/Sintel* /films/movies/
COPY --from=films /films/movies/Tears* /films/movies/
COPY --from=films /films/shows /films/shows
RUN install --directory --owner 1000 /demo
USER 1000
ENV KROMA_DATA_DIR=/demo \
    KROMA_MOVIES_DIRS=/films/movies \
    KROMA_SERIES_DIRS=/films/shows
