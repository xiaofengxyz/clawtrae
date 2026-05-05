import typer

                app = typer.Typer()

                @app.command()
                def migrate(path: str, dry_run: bool = False):
                    typer.echo(f"migrate {path} dry_run={dry_run}")

                if __name__ == "__main__":
                    app()
