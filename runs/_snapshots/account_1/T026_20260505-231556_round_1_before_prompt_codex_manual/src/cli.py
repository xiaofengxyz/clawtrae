import typer

app = typer.Typer()


@app.command()
def replay(event_file: str, dry_run: bool = True):
    typer.echo(f"replay {event_file} dry_run={dry_run}")


if __name__ == "__main__":
    app()
