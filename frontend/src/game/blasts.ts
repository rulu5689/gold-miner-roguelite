interface Rock {
  id: number;
  x: number;
  y: number;
  radius: number;
}

/**
 * Blasts the backend hasn't answered yet. What a blast destroys is the backend's call, and online its answer takes a
 * moment. Until then the rocks it can reach count as gone: a hook that caught one of them would ask for something that
 * no longer exists.
 */
export class Blasts<T extends Rock> {
  /** Rocks inside a blast (or several at once). */
  private readonly inside = new Map<number, number>();
  /** Rocks the hook had already caught in the same instant. */
  private readonly caughtInside = new Set<T>();
  /** What the backend knows the hook has. */
  private readonly told = new Set<number>();

  has = (item: { id: number }): boolean => this.inside.has(item.id);

  /** The hook has caught this. Returns whether to tell the backend now; if not, `over` brings it up again should it survive. */
  caught(item: T): boolean {
    if (this.has(item)) {
      this.caughtInside.add(item);
      return false;
    }
    this.told.add(item.id);
    return true;
  }

  /** A blast among these rocks. Call what it returns with the ids of those that are gone: it returns the survivors the hook has caught meanwhile. */
  start(spot: { x: number; y: number }, radius: number, rocks: readonly T[]): (destroyed: readonly number[]) => T[] {
    const reached = rocks.filter((rock) => !this.told.has(rock.id) && Math.hypot(rock.x - spot.x, rock.y - spot.y) <= radius + rock.radius);
    for (const { id } of reached) this.inside.set(id, (this.inside.get(id) ?? 0) + 1);
    return (destroyed) => {
      const survivors: T[] = [];
      for (const rock of reached) {
        const more = (this.inside.get(rock.id) ?? 1) - 1;
        if (more > 0) this.inside.set(rock.id, more);
        else this.inside.delete(rock.id);
        const gone = destroyed.includes(rock.id);
        if ((gone || more === 0) && this.caughtInside.delete(rock) && !gone) survivors.push(rock);
      }
      return survivors;
    };
  }

  clear(): void {
    this.inside.clear();
    this.caughtInside.clear();
    this.told.clear();
  }
}
