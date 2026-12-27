{
  description = "Environnement de développement minimal pour Kinetic (Pong roguelite PWA)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      supportedSystems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      pkgsFor = system: import nixpkgs { inherit system; };
    in
    {
      devShells = nixpkgs.lib.genAttrs supportedSystems (system:
        let
          pkgs = pkgsFor system;
        in
        {
          default = pkgs.mkShell {
            packages = with pkgs; [
              nodejs_22
              pnpm
            ];

            shellHook = ''
              echo "Kinetic dev shell prêt — Node $(node -v) / pnpm $(pnpm -v)"
              echo "Commandes utiles : pnpm install | pnpm dev | pnpm build"
            '';
          };
        }
      );
    };
}
