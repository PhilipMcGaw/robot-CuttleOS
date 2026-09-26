# BlueOS Adeept servo bench-test extension

This development extension exposes only the ADM133 PCA9685 channel 0 servo
output through BlueOS and a Blue Robotics Cockpit widget. It is intended to
repeat the unloaded bench test on the Raspberry Pi 4B. It is not a CuttleOS
Control driver and must not be used to operate a vehicle.

## Controls and limits

- Channel 0 only; no motor, other servo, GPIO, or sensor channels are exposed.
- Position commands are limited to 1400–1600 µs at 50 Hz, centred at 1500 µs.
- The Cockpit widget offers Apply, Centre, and Release controls.
- Startup does not move the servo. Release sets PCA9685 channel 0 full-off.
- Setting the PCA9685 frequency changes its shared frequency for all channels.
  This is acceptable only for the current unloaded bench setup, with motor
  outputs disconnected; it needs redesign before broader use.

BlueOS Extension Manager currently expects an image hosted in a Docker
repository; it does not support installing a local image. This source is not
published or installed by these files.

The service has no authentication. Its extension port must only be exposed on
the trusted bench network while the servo is unloaded. The limited pulse range
reduces motion but does not make remote operation safe.

## Local checks

Run the hardware-independent HTTP tests from this directory:

```sh
python3 -m unittest -v
```

Build for the Pi architecture before any BlueOS install. The extension requests
only `/dev/i2c-1` access. Review and grant that hardware permission through
BlueOS only when deliberately installing this development image.

References: [BlueOS extension development](https://blueos.cloud/docs/stable/development/extensions/)
and [Cockpit external integrations](https://blueos.cloud/cockpit/docs/latest/development/external-integrations/).
