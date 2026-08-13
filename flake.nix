{
  description = "Chati — WebRTC signaling server + React frontend, as a Nix flake";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  # The version this flake wraps. Bump it, then run `nix flake update`
  # (or manually fill in the new hashes — first build uses `lib.fakeSha256`
  # so Nix prints the real hash you paste in).
  # Must match the GitHub tag created by .github/workflows/build.yml (vX.Y.Z).
  outputs = { self, nixpkgs, flake-utils, ... }:
    let version = "1.0.0";
    in
    # ── Per-system packages ──────────────────────────────────────────
    # `nix build .#chati`  and  `nix run .#chati`
    # These fetch the binaries produced by the GitHub Actions workflow
    # and make them available as Flake packages.
    flake-utils.lib.eachDefaultSystem (system:
      let
        # nixpkgs configured with *this flake's own overlay*, so the
        # derivation lives in one place and is reused by both
        # `packages.<system>.chati` and the NixOS module below.
        pkgs = import nixpkgs {
          inherit system;
          overlays = [ self.overlays.chati ];
        };
      in
      {
        packages = rec {
          chati = pkgs.chati-bin;
          default = chati;
        };
        # `nix run .#chati` launches the signaling server.
        apps.default = {
          type = "app";
          program = "${pkgs.chati}/bin/chati";
        };
      })
    //
    # ── Overlay ──────────────────────────────────────────────────────
    # Adds `chati-bin` (and an alias `chati`) to every `pkgs`.
    # `final` is the (overlayed) target pkgs, so fetchurl/stdenv resolve
    # to the right system automatically.
    {
      overlays.chati = final: prev:
        let
          lib = final.lib;
          tag = "v${version}";
          release = "https://github.com/crayonnova/chati/releases/download/${tag}";

          # The prebuilt single executable, auto-patched onto Nix's glibc.
          chati-bin = final.stdenv.mkDerivation {
            pname = "chati-bin";
            inherit version;

            # Grab the prebuilt single executable straight off the GitHub release.
            src = final.fetchurl {
              url = "${release}/chati-linux";
              sha256 = lib.fakeSha256; # first build, paste the real hash it prints
            };

            # It's a raw binary, not a tarball to build.
            dontUnpack = true;
            dontBuild = true;

            # pkg's Linux binary is glibc-dynamically linked. NixOS's glibc
            # lives in /nix/store, so we rebind the ELF interpreter + rpath
            # to point at it. After this it runs on NixOS with NO steam-run
            # / nix-ld shim required.
            nativeBuildInputs = [ final.autoPatchelfHook ];
            buildInputs = [ final.glibc ];

            installPhase = ''
              mkdir -p $out/bin
              cp $src $out/bin/chati
              chmod +x $out/bin/chati
            '';

            meta = with lib; {
              description = "Chati WebRTC signaling server (single executable)";
              homepage = "https://github.com/crayonnova/chati";
              license = licenses.isc;
              platforms = [ "x86_64-linux" ];
              mainProgram = "chati";
            };
          };
        in {
          chati-bin = chati-bin;
          chati = chati-bin;
        };
    }
    //
    # ── NixOS module ─────────────────────────────────────────────────
    # Drop `inputs.chati.nixosModules.chati` into `imports` (or, in a
    # self-managed flake, `imports = [ self.nixosModules.chati ];`).
    # Exposes `services.chati` (package / port / env / firewall control).
    {
      nixosModules.chati = import ./nixos-module.nix;
    };
}
