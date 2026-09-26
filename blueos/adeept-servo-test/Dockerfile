FROM python:3.12-slim

LABEL version="0.1.0-beta.1"
LABEL type="example"
LABEL tags="adeept,servo,bench-test"
LABEL permissions='{"ExposedPorts":{"80/tcp":{}},"HostConfig":{"Devices":[{"PathOnHost":"/dev/i2c-1","PathInContainer":"/dev/i2c-1","CgroupPermissions":"rw"}],"PortBindings":{"80/tcp":[{"HostPort":""}]}}}'

WORKDIR /app
COPY server.py ./server.py
EXPOSE 80
CMD ["python", "server.py"]
