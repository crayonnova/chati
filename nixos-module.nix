# NixOS module for Chati.
#
# Wire it up in your flake (two lines — overlay + module):
#
#   inputs.chati.url = "github:crayonnova/chati";
#
#   nixosConfigurations.<host> = { ... }: {
#     imports = [ inputs.chati.nixosModules.chati ];
#     nixpkgs.overlays = [ inputs.chati.overlays.chati ];   # provides pkgs.chati-bin
#   };
#
# Why an overlay AND a module?  The overlay ships the (auto-patched)
# executable as `pkgs.chati-bin`; the module turns it into a systemd
# service. Keeping them separate is the standard flake idiom and lets
# you also pull the binary directly via `environment.systemPackages`.
#
# Alternatively, to run ad-hoc without a service:
#   nix run nixpkgs#nixos-24.05 -- ...   # or, if you've added inputs.chati:
#   nix run inputs.chati#chati
#
{ config, lib, pkgs, ... }:
let
  cfg = config.services.chati;
in
{
  options.services.chati = {
    enable = lib.mkEnableOption "Chati WebRTC signaling server";

    package = lib.mkPackageOption pkgs "chati-bin" { };

    port = lib.mkOption {
      type = lib.types.port;
      default = 3000;
      description = "TCP port the Express + Socket.IO signaling server listens on";
    };

    openFirewall = lib.mkOption {
      type = lib.types.bool;
      default = true;
      description = "Whether to open the configured port in the firewall";
    };

    environmentFile = lib.mkOption {
      type = with lib.types; nullOr path;
      default = null;
      description = "Path to an EnvironmentFile (e.g. from agenix/sops-nix) containing TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN";
    };

    environment = lib.mkOption {
      type = with lib.types; attrsOf str;
      default = { };
      description = "Extra environment variables passed to the service";
      example = {
        TWILIO_ACCOUNT_SID = "ACxxxxxxxxxxxxxxxx";
        TWILIO_AUTH_TOKEN  = "your_token";
      };
    };
  };

  config = lib.mkIf cfg.enable {
    # Surface the firewall port if requested.
    networking.firewall.allowedTCPPorts = lib.mkIf cfg.openFirewall [ cfg.port ];

    # Make the binary available on PATH too (so it can be run by hand).
    environment.systemPackages = [ cfg.package ];

    systemd.services.chati = {
      description = "Chati WebRTC Signaling Server";
      wantedBy = [ "multi-user.target" ];
      after = [ "network-online.target" ];
      wants = [ "network-online.target" ];

      serviceConfig = {
        # The pkg binary's entry point.
        ExecStart = "${cfg.package}/bin/chati";

        # PORT + any user-supplied vars (Twilio creds). dotenv.config() in
        # server.js reads ./.env but silently no-ops when no file is present,
        # so setting them via systemd is the recommended path.
        Environment =
          [ "PORT=${toString cfg.port}" ]
          ++ lib.mapAttrsToList (name: value: "${name}=${value}") cfg.environment;

        # Optional managed-secret file (agenix / sops-nix).
        EnvironmentFile = lib.mkIf (cfg.environmentFile != null) cfg.environmentFile;

        # Don't run as root; default port 3000 > 1024 so this works bare.
        User = "chati";
        Group = "chati";

        Restart = "always";
        RestartSec = "5s";

        # Least-privilege: the frontend is baked into the exe, so nothing
        # writable is needed at runtime.
        ProtectSystem = "strict";
        PrivateTmp = true;
        NoNewPrivileges = true;
        ProtectHome = true;
      };
    };

    # Create the dedicated `chati` system user/group used above.
    # (Omitted `shell` so it defaults to a nologin shell.)
    users.users.chati = {
      isSystemUser = true;
      group = "chati";
      home = "/var/lib/chati";
      createHome = true;
      homeMode = "0750";
    };
    users.groups.chati = { };
  };
}
