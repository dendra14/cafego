<?php

namespace Tests;

use App\Models\Menu;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use PHPOpenSourceSaver\JWTAuth\Facades\JWTAuth;

abstract class TestCase extends BaseTestCase
{
    protected const COLLECTIONS = ['users', 'menus', 'orders', 'payments', 'password_resets', 'counters'];

    // Respons palsu Get Status API Midtrans per order_code (diisi oleh test bila perlu)
    protected array $midtransStatus = [];

    protected function setUp(): void
    {
        parent::setUp();

        // Pengaman: jangan pernah mengosongkan database selain database testing
        $database = config('database.connections.mongodb.database');
        if (!str_ends_with((string) $database, '_test')) {
            $this->fail("Test dihentikan: database '$database' bukan database testing (*_test).");
        }

        foreach (self::COLLECTIONS as $name) {
            DB::connection('mongodb')->getCollection($name)->deleteMany([]);
        }

        // Midtrans dipalsukan: tidak ada transaksi sandbox sungguhan saat testing
        Http::fake([
            '*/v2/charge' => Http::response([
                'status_code' => '201',
                'transaction_id' => 'trx-test',
                'transaction_status' => 'pending',
                'qr_string' => '00020101TESTQR',
                'actions' => [['name' => 'generate-qr-code', 'url' => 'https://example.test/qr.png']],
            ]),
            // Get Status API: default transaksi tidak dikenal, kecuali diisi di $midtransStatus
            '*/status' => function ($request) {
                preg_match('#/v2/([^/]+)/status#', $request->url(), $m);
                $data = $this->midtransStatus[rawurldecode($m[1] ?? '')] ?? null;

                return $data
                    ? Http::response($data)
                    : Http::response(['status_code' => '404', 'status_message' => "Transaction doesn't exist."], 404);
            },
        ]);
    }

    protected function makeUser(string $role = 'owner', array $attrs = []): User
    {
        return User::create($attrs + [
            'name' => ucfirst($role) . ' Test',
            'username' => $role . '_' . uniqid(),
            'email' => $role . uniqid() . '@cafego.test',
            'password' => 'password123',
            'role' => $role,
            'is_active' => true,
        ]);
    }

    protected function makeMenu(array $attrs = []): Menu
    {
        return Menu::create($attrs + [
            'name' => 'Menu ' . uniqid(),
            'category' => 'Coffee',
            'description' => 'Menu uji',
            'price' => 20000,
            'cost' => 8000,
            'stock' => 10,
            'image' => null,
            'is_active' => true,
        ]);
    }

    protected function tokenFor(User $user): string
    {
        return JWTAuth::fromUser($user);
    }

    // Kirim request JSON ke API v1 (token opsional). Guard dilupakan tiap request
    // agar user dari request sebelumnya tidak terbawa (perilaku seperti request nyata).
    protected function api(string $method, string $uri, array $data = [], ?string $token = null): TestResponse
    {
        $this->app['auth']->forgetGuards();
        $this->app['tymon.jwt']->unsetToken(); // token request sebelumnya jangan terbawa

        $headers = ['Accept' => 'application/json'];
        if ($token) {
            $headers['Authorization'] = "Bearer $token";
        }

        return $this->json($method, '/api/v1' . $uri, $data, $headers);
    }

    // Payload webhook Midtrans dengan signature SHA-512 yang benar
    protected function webhook(string $orderCode, string $status, int $amount, bool $validSignature = true): array
    {
        $gross = number_format($amount, 2, '.', '');
        $key = config('services.midtrans.signature_key') ?: config('services.midtrans.server_key');
        $signature = hash('sha512', $orderCode . '200' . $gross . $key);

        return [
            'order_id' => $orderCode,
            'status_code' => '200',
            'gross_amount' => $gross,
            'transaction_status' => $status,
            'payment_type' => 'qris',
            'signature_key' => $validSignature ? $signature : str_repeat('0', 128),
        ];
    }
}
