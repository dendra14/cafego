<?php

namespace App\Models;

use MongoDB\Laravel\Eloquent\Model;

class Payment extends Model
{
    protected $connection = 'mongodb';
    protected $collection = 'payments';

    protected $fillable = [
        'order_id', 'gateway', 'gateway_order_id', 'transaction_id', 'payment_type',
        'gross_amount', 'transaction_status', 'qr_string', 'qr_url',
        'expires_at', 'paid_at', 'raw_notification',
    ];

    protected $casts = [
        'gross_amount' => 'integer',
        'expires_at' => 'datetime',
        'paid_at' => 'datetime',
    ];
}