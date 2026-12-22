FROM gradle:8.10.2-jdk17 AS build
WORKDIR /workspace
COPY . .
RUN gradle --no-daemon :app:installDist

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /workspace/app/build/install/app/ ./
ENV PORT=8080
EXPOSE 8080
CMD ["./bin/app"]
