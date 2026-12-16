<?php

namespace App\Http\Controllers;

use App\Models\Menu;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use MongoDB\BSON\Regex;

class MenuController extends Controller
{
    private const CATEGORIES = ['Coffee', 'Non Coffee', 'Pastries', 'Food'];

    // Harga pokok (HPP) hanya boleh dilihat Owner. Customer & Kasir tidak menerimanya.
    private function canSeeCost(): bool
    {
        try {
            $user = auth('api')->user();
        } catch (\Throwable $e) {
            return false;
        }

        return $user && $user->role === 'owner';
    }

    private function format(Menu $menu, bool $withCost = false): array
    {
        $data = [
            'id' => (string) $menu->getKey(),
            'name' => $menu->name,
            'category' => $menu->category,
            'description' => $menu->description,
            'price' => (int) $menu->price,
            'stock' => (int) $menu->stock,
            'image' => $menu->image,
            'is_active' => (bool) $menu->is_active,
        ];

        if ($withCost) {
            $data['cost'] = (int) ($menu->cost ?? 0);
        }

        return $data;
    }

    // GET /api/v1/menus?search=&category=&sort=&page=&limit=
    public function index(Request $request)
    {
        $request->validate([
            'search' => 'nullable|string|max:100',
            'category' => ['nullable', Rule::in(self::CATEGORIES)],
            'sort' => 'nullable|in:name_asc,name_desc,price_asc,price_desc',
            'page' => 'nullable|integer|min:1',
            'limit' => 'nullable|integer|min:1|max:100',
        ]);

        $withCost = $this->canSeeCost();
        $query = Menu::where('is_active', true);

        if ($search = $request->query('search')) {
            $query->where('name', 'regex', new Regex(preg_quote($search), 'i'));
        }

        if ($category = $request->query('category')) {
            $query->where('category', $category);
        }

        match ($request->query('sort', 'name_asc')) {
            'name_desc' => $query->orderBy('name', 'desc'),
            'price_asc' => $query->orderBy('price', 'asc'),
            'price_desc' => $query->orderBy('price', 'desc'),
            default => $query->orderBy('name', 'asc'),
        };

        $paginator = $query->paginate((int) $request->query('limit', 20));

        return response()->json([
            'data' => collect($paginator->items())->map(fn ($m) => $this->format($m, $withCost))->values(),
            'meta' => [
                'page' => $paginator->currentPage(),
                'limit' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ],
        ]);
    }

    // GET /api/v1/menus/{id}
    public function show(string $id)
    {
        $menu = Menu::where('is_active', true)->find($id);

        if (!$menu) {
            return response()->json(['message' => 'Menu tidak ditemukan'], 404);
        }

        return response()->json($this->format($menu, $this->canSeeCost()));
    }

    // POST /api/v1/menus (owner)
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:100',
            'category' => ['required', Rule::in(self::CATEGORIES)],
            'description' => 'nullable|string|max:500',
            'price' => 'required|integer|min:0',
            'cost' => 'required|integer|min:0',
            'stock' => 'required|integer|min:0',
            'image' => 'nullable|string|max:500',
        ]);

        $menu = Menu::create($data + ['is_active' => true]);

        return response()->json([
            'message' => 'Menu berhasil ditambahkan',
            'menu' => $this->format($menu, $this->canSeeCost()),
        ], 201);
    }

    // PUT /api/v1/menus/{id} (owner)
    public function update(Request $request, string $id)
    {
        $menu = Menu::where('is_active', true)->find($id);

        if (!$menu) {
            return response()->json(['message' => 'Menu tidak ditemukan'], 404);
        }

        $data = $request->validate([
            'name' => 'sometimes|required|string|max:100',
            'category' => ['sometimes', 'required', Rule::in(self::CATEGORIES)],
            'description' => 'nullable|string|max:500',
            'price' => 'sometimes|required|integer|min:0',
            'cost' => 'sometimes|required|integer|min:0',
            'stock' => 'sometimes|required|integer|min:0',
            'image' => 'nullable|string|max:500',
        ]);

        $menu->fill($data)->save();

        return response()->json([
            'message' => 'Menu berhasil diperbarui',
            'menu' => $this->format($menu, $this->canSeeCost()),
        ]);
    }

    // PATCH /api/v1/menus/{id}/stock (owner, kasir)
    public function updateStock(Request $request, string $id)
    {
        $data = $request->validate([
            'stock' => 'required|integer|min:0',
        ]);

        $menu = Menu::where('is_active', true)->find($id);

        if (!$menu) {
            return response()->json(['message' => 'Menu tidak ditemukan'], 404);
        }

        $menu->stock = $data['stock'];
        $menu->save();

        return response()->json([
            'message' => 'Stok berhasil diperbarui',
            'menu' => $this->format($menu, $this->canSeeCost()),
        ]);
    }

    // DELETE /api/v1/menus/{id} (owner) -> diarsipkan, bukan dihapus
    public function destroy(string $id)
    {
        $menu = Menu::where('is_active', true)->find($id);

        if (!$menu) {
            return response()->json(['message' => 'Menu tidak ditemukan'], 404);
        }

        $menu->is_active = false;
        $menu->save();

        return response()->json(['message' => 'Menu berhasil diarsipkan']);
    }
}
